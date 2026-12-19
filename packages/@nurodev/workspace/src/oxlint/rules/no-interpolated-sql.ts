import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

// A statement that reads or writes rows, with the clause that confirms it is SQL. Schema
// changes are left out, because a table or column name cannot be a parameter.
const SQL_STATEMENT =
	/^\s*(?:select\b[\s\S]*\bfrom\b|(?:insert|replace)\s+(?:or\s+\w+\s+)?into\b|update\b[\s\S]*\bset\b|delete\s+from\b|with\b[\s\S]*\bas\s*\()/iu;

// Stands in for a value, so the text around it still reads as SQL.
const PLACEHOLDER = '?';

/**
 * Tells whether a template is tagged with `sql`, such as Drizzle's `` sql`...` ``, which
 * turns each value into a parameter.
 */
function isSqlTagged(node: ESTree.TemplateLiteral): boolean {
	const { parent } = node;
	return (
		parent.type === 'TaggedTemplateExpression' &&
		parent.tag.type === 'Identifier' &&
		parent.tag.name === 'sql'
	);
}

/**
 * Flattens a chain of `+` into its operands, such as `a`, `b` and `c` for `a + b + c`.
 */
function getOperands(node: ESTree.Node): Array<ESTree.Node> {
	if (node.type !== 'BinaryExpression' || node.operator !== '+') return [node];

	return [...getOperands(node.left), ...getOperands(node.right)];
}

function isString(node: ESTree.Node): boolean {
	return node.type === 'Literal' && typeof node.value === 'string';
}

export const noInterpolatedSql = defineRule({
	create: (context) => ({
		BinaryExpression: (node): void => {
			const { parent } = node;
			if (node.operator !== '+') return;
			if (parent.type === 'BinaryExpression' && parent.operator === '+') return;

			const operands = getOperands(node);
			if (operands.every(isString)) return;

			const text = operands
				.map((operand) =>
					operand.type === 'Literal' ? String(operand.value) : PLACEHOLDER,
				)
				.join('');
			if (!SQL_STATEMENT.test(text)) return;

			context.report({
				messageId: 'noInterpolatedSql',
				node,
			});
		},
		TemplateLiteral: (node): void => {
			if (node.expressions.length === 0 || isSqlTagged(node)) return;

			const text = node.quasis.map((quasi) => quasi.value.raw).join(PLACEHOLDER);
			if (!SQL_STATEMENT.test(text)) return;

			context.report({
				messageId: 'noInterpolatedSql',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow SQL text that a template literal or a concatenation builds from values, so every query is parameterized.`,
		},
		messages: {
			noInterpolatedSql: `Do not build SQL text from values, because a value can change the query. Bind each value as a parameter, such as \`exec('SELECT * FROM users WHERE id = ?', id)\`, or use Drizzle's \`sql\` tag.`,
		},
		type: 'problem',
	},
});
