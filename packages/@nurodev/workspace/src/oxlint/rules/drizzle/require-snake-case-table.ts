import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const TABLE_FUNCTIONS = new Set(['mysqlTable', 'pgTable', 'sqliteTable']);
const SNAKE_CASE = /^[a-z][\da-z]*(?:_[\da-z]+)*$/u;

/**
 * Tells whether a call creates a Drizzle table, such as `sqliteTable('users', ...)` or
 * `pgTable.withRLS('users', ...)`.
 */
function isTableCall({ callee }: ESTree.CallExpression): boolean {
	if (callee.type === 'Identifier') return TABLE_FUNCTIONS.has(callee.name);

	return (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'pgTable' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'withRLS'
	);
}

export const requireSnakeCaseTable = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const [name] = node.arguments;
			if (!isTableCall(node)) return;
			if (name?.type !== 'Literal' || typeof name.value !== 'string') return;

			if (!SNAKE_CASE.test(name.value)) {
				context.report({
					data: { name: name.value },
					messageId: 'requireSnakeCase',
					node: name,
				});
				return;
			}

			if (!name.value.endsWith('s')) {
				context.report({
					data: { name: name.value },
					messageId: 'requirePlural',
					node: name,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require the name of a Drizzle table to be plural and in snake_case, such as \`user_sessions\`.`,
		},
		messages: {
			requirePlural: `Name the table \`{{ name }}\` in the plural, such as \`user_sessions\`, because it holds many rows.`,
			requireSnakeCase: `Name the table \`{{ name }}\` in snake_case: lowercase words joined by \`_\`, such as \`user_sessions\`.`,
		},
		type: 'suggestion',
	},
});
