import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { getStorageMethod } from '#/oxlint/utils/durable-object.ts';

const WRITE_METHODS = new Set(['delete', 'deleteAll', 'put']);
const WRITE_SQL = /^['"`]\s*(?:alter|create|delete|drop|insert|replace|update)\b/iu;

/**
 * A storage write in a function, or an `await` where the function yields.
 */
interface Event {
	end: number;
	kind: 'await' | 'write';
	node: ESTree.Node;
}

/**
 * Tells whether a call runs SQL that writes, such as an `INSERT` through
 * `storage.sql.exec()`.
 */
function isSqlWrite(node: ESTree.CallExpression, source: SourceCode): boolean {
	const { callee } = node;
	if (
		callee.type !== 'MemberExpression' ||
		callee.property.type !== 'Identifier' ||
		callee.property.name !== 'exec' ||
		callee.object.type !== 'MemberExpression' ||
		callee.object.property.type !== 'Identifier' ||
		callee.object.property.name !== 'sql' ||
		callee.object.object.type !== 'MemberExpression' ||
		callee.object.object.property.type !== 'Identifier' ||
		callee.object.object.property.name !== 'storage'
	) {
		return false;
	}

	const [query] = node.arguments;
	return (
		(query?.type === 'Literal' || query?.type === 'TemplateLiteral') &&
		WRITE_SQL.test(source.getText(query))
	);
}

function isStorageWrite(node: ESTree.CallExpression, source: SourceCode): boolean {
	const method = getStorageMethod(node);
	return (method !== null && WRITE_METHODS.has(method)) || isSqlWrite(node, source);
}

function findFunction(node: ESTree.Node): ESTree.Node | null {
	let current = node.parent;
	while (current) {
		if (
			current.type === 'ArrowFunctionExpression' ||
			current.type === 'FunctionDeclaration' ||
			current.type === 'FunctionExpression'
		) {
			return current;
		}

		current = current.parent;
	}

	return null;
}

export const noAwaitBetweenWrites = defineRule({
	create: (context) => {
		const events = new Map<ESTree.Node | null, Array<Event>>();

		function record(node: ESTree.Node, kind: Event['kind']): void {
			const owner = findFunction(node);
			const list = events.get(owner) ?? [];
			list.push({ end: node.end, kind, node });
			events.set(owner, list);
		}

		return {
			AwaitExpression: (node): void => {
				record(node, 'await');
			},
			CallExpression: (node): void => {
				if (isStorageWrite(node, context.sourceCode)) {
					record(node, 'write');
				}
			},
			'Program:exit': (): void => {
				for (const list of events.values()) {
					// A call ends where the `await` that wraps it ends, and it runs first.
					const ordered = list.toSorted(
						(a, b) =>
							a.end - b.end ||
							Number(a.kind === 'await') - Number(b.kind === 'await'),
					);

					let hasWritten = false;
					let hasAwaited = false;
					for (const { kind, node } of ordered) {
						if (kind === 'await') {
							hasAwaited = hasWritten;
							continue;
						}

						if (hasAwaited) {
							context.report({
								messageId: 'noAwaitBetweenWrites',
								node,
							});
						}

						hasWritten = true;
						hasAwaited = false;
					}
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow an \`await\` between two storage writes in one function, because it splits them into separate commits.`,
		},
		messages: {
			noAwaitBetweenWrites: `An \`await\` runs between this write and the one before it, so they commit separately, and a failure here leaves the earlier write in place. Drop the \`await\` on the writes, because output gates hold the response until they land. Or batch them with \`put({ ... })\` or \`transactionSync()\`.`,
		},
		type: 'problem',
	},
});
