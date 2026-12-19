import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

/**
 * How a call touches the storage of a Durable Object.
 */
export type StorageAccess = 'read' | 'write';

const STORAGE_METHODS = new Map<string, StorageAccess>([
	['delete', 'write'],
	['deleteAll', 'write'],
	['get', 'read'],
	['list', 'read'],
	['put', 'write'],
]);
const READ_SQL = /^['"`]\s*select\b/iu;
const SCHEMA_SQL = /^['"`]\s*(?:alter|create|drop)\b/iu;
const WRITE_SQL = /^['"`]\s*(?:alter|create|delete|drop|insert|replace|update)\b/iu;

/**
 * Reads the method that a call invokes on the storage of a Durable Object.
 *
 * @param call Call to read
 * @returns The method name, such as `setAlarm` for `this.ctx.storage.setAlarm()`, or
 *   `null`
 */
export function getStorageMethod({ callee }: ESTree.CallExpression): string | null {
	if (
		callee.type !== 'MemberExpression' ||
		callee.property.type !== 'Identifier' ||
		callee.object.type !== 'MemberExpression' ||
		callee.object.property.type !== 'Identifier' ||
		callee.object.property.name !== 'storage'
	) {
		return null;
	}

	return callee.property.name;
}

/**
 * Tells whether a call is `blockConcurrencyWhile()` on a Durable Object state, such as
 * `this.ctx.blockConcurrencyWhile()`.
 *
 * @param call Call to check
 * @returns Whether the call invokes a method named `blockConcurrencyWhile`
 */
export function isBlockConcurrencyWhile({ callee }: ESTree.CallExpression): boolean {
	return (
		callee.type === 'MemberExpression' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'blockConcurrencyWhile'
	);
}

function isSqlExec({ callee }: ESTree.CallExpression): boolean {
	return (
		callee.type === 'MemberExpression' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'exec' &&
		callee.object.type === 'MemberExpression' &&
		callee.object.property.type === 'Identifier' &&
		callee.object.property.name === 'sql' &&
		callee.object.object.type === 'MemberExpression' &&
		callee.object.object.property.type === 'Identifier' &&
		callee.object.object.property.name === 'storage'
	);
}

/**
 * Reads the SQL that a call runs through `storage.sql.exec()`, when it is a literal.
 *
 * @param call Call to read
 * @param source Source code of the file
 * @returns The source text of the literal, quotes included, or `null`
 */
export function getSqlText(
	call: ESTree.CallExpression,
	source: SourceCode,
): string | null {
	const [query] = call.arguments;
	if (!isSqlExec(call)) return null;
	if (query?.type !== 'Literal' && query?.type !== 'TemplateLiteral') return null;

	return source.getText(query);
}

/**
 * Tells whether a call changes the schema of the SQLite database of a Durable Object,
 * with `CREATE`, `ALTER` or `DROP` in a literal that `storage.sql.exec()` runs.
 *
 * @param call Call to check
 * @param source Source code of the file, to read the SQL
 * @returns Whether the call runs a statement that changes the schema
 */
export function isSchemaChange(call: ESTree.CallExpression, source: SourceCode): boolean {
	const text = getSqlText(call, source);
	return text !== null && SCHEMA_SQL.test(text);
}

/**
 * Tells whether a call reads or writes the storage of a Durable Object, through a method
 * such as `storage.put()`, or through SQL in a literal that `storage.sql.exec()` runs.
 *
 * @param call Call to check
 * @param source Source code of the file, to read the SQL
 * @returns How the call touches storage, or `null` when it does not, or when it cannot
 *   tell
 */
export function getStorageAccess(
	call: ESTree.CallExpression,
	source: SourceCode,
): StorageAccess | null {
	const text = getSqlText(call, source);
	if (text !== null && READ_SQL.test(text)) return 'read';
	if (text !== null && WRITE_SQL.test(text)) return 'write';

	const method = getStorageMethod(call);
	if (method === null) return null;

	return STORAGE_METHODS.get(method) ?? null;
}

/**
 * Tells whether a call is the global `fetch()`, or `safeFetch()` from
 * `@nurodev/workers-utils/fetch`.
 */
function isFetch({ callee }: ESTree.CallExpression): boolean {
	if (callee.type === 'Identifier') {
		return callee.name === 'fetch' || callee.name === 'safeFetch';
	}

	return (
		callee.type === 'MemberExpression' &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'globalThis' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'fetch'
	);
}

/**
 * Tells whether an expression is the bindings of a Worker, as `env` or `this.env`.
 */
function isEnv(node: ESTree.Node): boolean {
	if (node.type === 'Identifier') {
		return node.name === 'env';
	}

	return (
		node.type === 'MemberExpression' &&
		node.object.type === 'ThisExpression' &&
		node.property.type === 'Identifier' &&
		node.property.name === 'env'
	);
}

/**
 * Tells whether a call does I/O outside the Durable Object: `fetch()`, `safeFetch()`, or
 * a method of a binding, such as `this.env.BUCKET.get()`.
 *
 * @param call Call to check
 * @returns Whether the call does I/O that storage does not guard
 */
export function isIoCall(call: ESTree.CallExpression): boolean {
	const { callee } = call;
	return (
		isFetch(call) ||
		(callee.type === 'MemberExpression' &&
			callee.object.type === 'MemberExpression' &&
			isEnv(callee.object.object))
	);
}

/**
 * Tells whether a class may be a Durable Object. A class that inherits from one in
 * another file counts, so only a class without a parent, or a Worker entrypoint, is ruled
 * out.
 *
 * @param node Class to check
 * @returns Whether the class has a parent other than `WorkerEntrypoint`
 */
export function isMaybeDurableObject(node: ESTree.Class): boolean {
	const { superClass } = node;
	if (superClass === null) return false;

	return superClass.type !== 'Identifier' || superClass.name !== 'WorkerEntrypoint';
}

/**
 * Tells whether a call accepts a hibernatable WebSocket, such as
 * `this.ctx.acceptWebSocket(server)`.
 *
 * @param call Call to check
 * @returns Whether the call invokes a method named `acceptWebSocket`
 */
export function isAcceptWebSocket({ callee }: ESTree.CallExpression): boolean {
	return (
		callee.type === 'MemberExpression' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'acceptWebSocket'
	);
}
