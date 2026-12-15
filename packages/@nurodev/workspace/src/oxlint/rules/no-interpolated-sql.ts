import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';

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
 * Tells whether a part of a text is anything but fixed text.
 */
function hasValue(part: ESTree.Node): boolean {
	if (part.type === 'TemplateLiteral') {
		return part.expressions.length > 0;
	}
	if (part.type === 'BinaryExpression' && part.operator === '+') {
		return hasValue(part.left) || hasValue(part.right);
	}

	return part.type !== 'Literal';
}

function isBuiltFromValues(text: ESTree.Node | undefined): boolean {
	const isBuilt = text?.type === 'TemplateLiteral' || text?.type === 'BinaryExpression';
	return isBuilt && hasValue(text);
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
			const isDatabase = DATABASE_NAME.test(getLastName(callee.object) ?? '');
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
