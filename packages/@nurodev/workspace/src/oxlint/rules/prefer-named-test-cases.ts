import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const TABLE_METHODS = new Set(['each', 'for']);
const TEST_FUNCTIONS = new Set(['describe', 'it', 'test']);

/** Checks for a table call such as `it.for(cases)` or `describe.skip.each(cases)`. */
function isTableCall(node: ESTree.Expression): node is ESTree.CallExpression {
	if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') {
		return false;
	}

	const { property } = node.callee;
	if (property.type !== 'Identifier' || !TABLE_METHODS.has(property.name)) {
		return false;
	}

	let root = node.callee.object;
	while (root.type === 'MemberExpression') {
		root = root.object;
	}

	return root.type === 'Identifier' && TEST_FUNCTIONS.has(root.name);
}

export const preferNamedTestCases = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isTableCall(node.callee)) {
				return;
			}

			const [cases] = node.callee.arguments;
			const [, callback] = node.arguments;
			const tuple =
				cases?.type === 'ArrayExpression'
					? cases.elements.find(
							(element) => element?.type === 'ArrayExpression',
						)
					: undefined;
			const pattern =
				callback?.type === 'ArrowFunctionExpression' ||
				callback?.type === 'FunctionExpression'
					? callback.params.find(
							(parameter) => parameter.type === 'ArrayPattern',
						)
					: undefined;

			const positional = tuple ?? pattern;
			if (positional === undefined || positional === null) {
				return;
			}

			context.report({
				messageId: 'preferNamedTestCases',
				node: positional,
			});
		},
	}),
	meta: {
		docs: {
			description: `Prefer an object with named properties over a positional tuple for each case of a test table.`,
		},
		messages: {
			preferNamedTestCases: `Give each case named properties, as in \`it.for([{ input, expected }])\`, instead of a positional tuple.`,
		},
		type: 'suggestion',
	},
});
