import { defineRule } from 'vite-plus/lint/plugins';

const PLURAL = /(?:children|criteria|data|media|men|people|s)$/u;
const SNAKE_CASE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u;
const TABLE_BUILDERS = new Set(['mysqlTable', 'pgTable', 'sqliteTable']);

export const requireSnakeCaseTable = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const [name] = node.arguments;
			if (
				node.callee.type !== 'Identifier' ||
				!TABLE_BUILDERS.has(node.callee.name) ||
				name?.type !== 'Literal' ||
				typeof name.value !== 'string' ||
				(SNAKE_CASE.test(name.value) && PLURAL.test(name.value))
			) {
				return;
			}

			context.report({
				data: { name: name.value },
				messageId: 'requireSnakeCaseTable',
				node: name,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require the name of a Drizzle table to be plural and in snake_case.`,
		},
		messages: {
			requireSnakeCaseTable: `Name the table '{{name}}' in snake_case and in the plural, such as 'user_profiles'.`,
		},
		type: 'suggestion',
	},
});
