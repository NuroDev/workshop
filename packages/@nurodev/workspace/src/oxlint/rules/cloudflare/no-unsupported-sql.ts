import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';

const TRANSACTION =
	/(?:^|;)\s*(?<statement>BEGIN|COMMIT|END|RELEASE|ROLLBACK|SAVEPOINT)\b/iu;
const UNSUPPORTED =
	/(?:^|;)\s*(?<statement>ATTACH|CREATE\s+TEMP(?:ORARY)?|PRAGMA\s+(?:journal_mode|user_version)|VACUUM)\b/iu;
const TRIGGER = /\bCREATE\s+(?:TEMP(?:ORARY)?\s+)?TRIGGER\b/iu;

/**
 * Reads the fixed text of a SQL argument.
 */
function getSql(text: ESTree.Node | undefined): string | undefined {
	if (text?.type === 'Literal') {
		return typeof text.value === 'string' ? text.value : undefined;
	}

	return text?.type === 'TemplateLiteral'
		? text.quasis.map(({ value }) => value.raw).join('?')
		: undefined;
}

export const noUnsupportedSql = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				getLastName(callee) !== 'exec' ||
				getLastName(callee.object) !== 'sql'
			) {
				return;
			}

			const [text] = node.arguments;
			const sql = getSql(text);
			if (text === undefined || sql === undefined) {
				return;
			}

			// The body of a trigger ends with `; END`, which is not a transaction.
			const transaction = TRIGGER.test(sql) ? null : TRANSACTION.exec(sql);
			const match = transaction ?? UNSUPPORTED.exec(sql);
			const statement = match?.groups?.['statement'];
			if (statement === undefined) {
				return;
			}

			context.report({
				data: { statement: statement.replaceAll(/\s+/gu, ' ').toUpperCase() },
				messageId: transaction ? 'noTransactionSql' : 'noUnsupportedSql',
				node: text,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow SQL statements that the storage of a Durable Object rejects at runtime.`,
		},
		messages: {
			noTransactionSql: `\`sql.exec()\` throws on \`{{statement}}\`. Run the statements in a \`transactionSync()\` callback, which rolls back when it throws.`,
			noUnsupportedSql: `\`sql.exec()\` throws on \`{{statement}}\`, because Durable Objects do not support it.`,
		},
		type: 'problem',
	},
});
