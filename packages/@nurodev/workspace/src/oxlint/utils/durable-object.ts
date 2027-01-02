import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { getMethodName } from '#/oxlint/utils/chain.ts';

export type StorageAccess = 'read' | 'write';

interface StorageApi {
	/**
	 * Module that a file must import before its calls count, for an API whose calls look
	 * like those of other objects.
	 */
	module?: string;
	operations: ReadonlyMap<string, StorageAccess>;
	readOperation: (call: ESTree.CallExpression, source: SourceCode) => string | null;
}

const STORAGE_APIS: ReadonlyArray<StorageApi> = [
	{
		operations: new Map([
			['delete', 'write'],
			['deleteAll', 'write'],
			['get', 'read'],
			['list', 'read'],
			['put', 'write'],
		]),
		readOperation: getStorageMethod,
	},
	{
		operations: new Map([
			['delete', 'write'],
			['get', 'read'],
			['list', 'read'],
			['put', 'write'],
		]),
		readOperation: getStorageKVMethod,
	},
	{
		operations: new Map([
			['alter', 'write'],
			['create', 'write'],
			['delete', 'write'],
			['drop', 'write'],
			['insert', 'write'],
			['replace', 'write'],
			['select', 'read'],
			['update', 'write'],
		]),
		readOperation: getSqlKeyword,
	},
	{
		module: '@nurodev/workers-utils/durable-kv',
		operations: new Map([
			['delete', 'write'],
			['get', 'read'],
			['list', 'read'],
			['put', 'write'],
		]),
		readOperation: getHelperOperation,
	},
	{
		module: '@nurodev/workers-utils/durable-orm',
		operations: new Map([
			['create', 'write'],
			['delete', 'write'],
			['query', 'read'],
			['update', 'write'],
		]),
		readOperation: getHelperOperation,
	},
];
const SCHEMA_SQL = /^['"`]\s*(?:alter|create|drop)\b/iu;
const SQL_KEYWORD = /^['"`]\s*(?<keyword>\w+)/u;

function isMember(node: ESTree.Node, name: string): node is ESTree.MemberExpression {
	return (
		node.type === 'MemberExpression' &&
		node.property.type === 'Identifier' &&
		node.property.name === name
	);
}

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

/**
 * Reads the method that a call invokes on the synchronous key-value storage of a Durable
 * Object, such as `put` for `this.ctx.storage.kv.put()`.
 */
function getStorageKVMethod(call: ESTree.CallExpression): string | null {
	const { callee } = call;
	return callee.type === 'MemberExpression' &&
		isMember(callee.object, 'kv') &&
		isMember(callee.object.object, 'storage')
		? getMethodName(call)
		: null;
}

/**
 * Reads the operation of a call on a `DurableKV` or a `DurableORM`, which comes before
 * the name of the entry or the table, such as `put` for `this.#kv.put.presence()`.
 */
function getHelperOperation({ callee }: ESTree.CallExpression): string | null {
	return callee.type === 'MemberExpression' &&
		callee.object.type === 'MemberExpression' &&
		!callee.object.computed &&
		callee.object.property.type === 'Identifier'
		? callee.object.property.name
		: null;
}

function isSqlExec({ callee }: ESTree.CallExpression): boolean {
	return (
		isMember(callee, 'exec') &&
		isMember(callee.object, 'sql') &&
		isMember(callee.object.object, 'storage')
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

function getSqlKeyword(call: ESTree.CallExpression, source: SourceCode): string | null {
	const keyword = getSqlText(call, source)?.match(SQL_KEYWORD)?.groups?.keyword;
	return keyword?.toLowerCase() ?? null;
}

function importsModule({ ast }: SourceCode, module: string): boolean {
	return ast.body.some(
		(statement) =>
			statement.type === 'ImportDeclaration' && statement.source.value === module,
	);
}

/**
 * Tells whether a call reads or writes the storage of a Durable Object. It knows these
 * calls:
 *
 * - A method of `storage` or `storage.kv`, such as `storage.put()`.
 * - `storage.sql.exec()` with SQL in a literal.
 * - An operation of a `DurableKV` or a `DurableORM`, such as `kv.put.presence()`, in a file
 *   that imports the module of that class.
 *
 * @param call Call to check
 * @param source Source code of the file, to read the SQL and the imports
 * @returns How the call touches storage, or `null` when it does not, or when it cannot
 *   tell
 */
export function getStorageAccess(
	call: ESTree.CallExpression,
	source: SourceCode,
): StorageAccess | null {
	for (const { module, operations, readOperation } of STORAGE_APIS) {
		const access = operations.get(readOperation(call, source) ?? '');
		if (access === undefined) continue;
		if (module === undefined || importsModule(source, module)) return access;
	}

	return null;
}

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
