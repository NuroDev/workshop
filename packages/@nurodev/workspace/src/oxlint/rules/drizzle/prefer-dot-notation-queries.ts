import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getMethodName } from '#/oxlint/utils/chain.ts';

// Methods after `from()` that a relational query can express. `all()` and `get()` run a
// SQLite query.
const RELATIONAL_METHODS = new Set(['all', 'get', 'limit', 'offset', 'orderBy', 'where']);

/**
 * Tells whether a call is `select()` without a column selection.
 */
function isSelectAll(node: ESTree.Node): boolean {
	return (
		node.type === 'CallExpression' &&
		getMethodName(node) === 'select' &&
		node.arguments.length === 0
	);
}

/**
 * Tells whether every method chained after a call is one a relational query can express.
 */
function hasOnlyRelationalMethods(call: ESTree.CallExpression): boolean {
	const member = call.parent;
	if (member.type !== 'MemberExpression' || member.object !== call) return true;

	const next = member.parent;
	if (next.type !== 'CallExpression' || next.callee !== member) return true;

	const method = getMethodName(next);
	return (
		method !== null &&
		RELATIONAL_METHODS.has(method) &&
		hasOnlyRelationalMethods(next)
	);
}

export const preferDotNotationQueries = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				const [table] = node.arguments;
				if (callee.type !== 'MemberExpression') return;
				if (getMethodName(node) !== 'from') return;
				if (!isSelectAll(callee.object)) return;
				const isTable =
					table?.type === 'Identifier' || table?.type === 'MemberExpression';
				if (!isTable) return;
				if (!hasOnlyRelationalMethods(node)) return;

				context.report({
					data: { table: source.getText(table) },
					messageId: 'preferDotNotationQueries',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Prefer a Drizzle relational query, such as \`db.query.users.findMany()\`, over \`db.select().from(users)\` when it can express the query.`,
		},
		messages: {
			preferDotNotationQueries: `Query \`{{ table }}\` with \`db.query\`, such as \`findMany()\` or \`findFirst()\`. A relational query expresses this select, and returns typed relations with \`with\`.`,
		},
		type: 'suggestion',
	},
});
