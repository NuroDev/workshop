import { defineRule } from 'vite-plus/lint/plugins';

import { getSqlText } from '#/oxlint/utils/durable-object.ts';

const USER_VERSION = /\bpragma\s+(?:\w+\.)?user_version\b/iu;

export const noPragmaUserVersion = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const text = getSqlText(node, context.sourceCode);
			if (text === null || !USER_VERSION.test(text)) return;

			context.report({
				messageId: 'noPragmaUserVersion',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`PRAGMA user_version\` in SQL that a Durable Object runs, because its SQLite does not support it.`,
		},
		messages: {
			noPragmaUserVersion: `The SQLite of a Durable Object does not support this pragma. Record the applied migrations in a table, such as \`_sql_schema_migrations\`, and read the highest id from it.`,
		},
		type: 'problem',
	},
});
