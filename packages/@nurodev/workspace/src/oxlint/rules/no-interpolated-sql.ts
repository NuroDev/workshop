import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const DATABASE_NAME = /^(?:database|db|sql)$/iu;
/**
 * The methods that take SQL text, and whether only a database object has them. `exec`
 * also belongs to a regular expression, and `raw` to `String`.
 */
const SQL_METHODS = new Map([
	['exec', true],
	['prepare', false],
	['raw', true],
	['unsafe', true],
]);

/**
 * Reads the name an expression ends in, such as `sql` for `this.ctx.storage.sql`.
 */
function getTrailingName(expression: ESTree.Node): string | undefined {
	if (expression.type === 'Identifier') {
		return expression.name;
	}

	return expression.type === 'MemberExpression' &&
		expression.property.type === 'Identifier'
		? expression.property.name
		: undefined;
}

function isBuiltFromValues(text: ESTree.Node | undefined): boolean {
	return (
		(text?.type === 'TemplateLiteral' && text.expressions.length > 0) ||
		(text?.type === 'BinaryExpression' && text.operator === '+')
	);
}

export const noInterpolatedSql = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				callee.computed ||
				callee.property.type !== 'Identifier'
			) {
				return;
			}

			const needsDatabase = SQL_METHODS.get(callee.property.name);
			const isDatabase = DATABASE_NAME.test(getTrailingName(callee.object) ?? '');
			if (needsDatabase === undefined || (needsDatabase && !isDatabase)) {
				return;
			}

			const [text] = node.arguments;
			if (!isBuiltFromValues(text)) {
				return;
			}

			context.report({
				data: { method: callee.property.name },
				messageId: 'noInterpolatedSql',
				node: text ?? node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow SQL text that a template literal or a concatenation builds from values, so every query is parameterized.`,
		},
		messages: {
			noInterpolatedSql: `Do not build the SQL of \`{{method}}()\` from values. Write a \`?\` placeholder and bind the value, so it cannot change the query.`,
		},
		type: 'problem',
	},
});
