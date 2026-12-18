import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const PLACEHOLDER = /%[#Odfijos]/u;
const TABLE_METHODS = new Set(['each', 'for']);
const TEST_FUNCTIONS = new Set(['describe', 'it', 'test']);

/**
 * Checks for a table call such as `it.for(cases)` or `describe.skip.each(cases)`.
 */
function isTableCall(node: ESTree.Node): node is ESTree.CallExpression {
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

/**
 * Finds the first case that a table writes as a tuple, or the tuple that its callback
 * destructures.
 */
function findTuple(
	cases: ESTree.Node | undefined,
	callback: ESTree.Node | undefined,
): ESTree.Node | null {
	if (cases?.type === 'ArrayExpression') {
		const tuple = cases.elements.find(
			(element) => element?.type === 'ArrayExpression',
		);
		if (tuple) return tuple;
	}

	if (
		callback?.type !== 'ArrowFunctionExpression' &&
		callback?.type !== 'FunctionExpression'
	) {
		return null;
	}

	return callback.params.find((parameter) => parameter.type === 'ArrayPattern') ?? null;
}

export const preferNamedTestCases = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isTableCall(node.callee)) return;

			const [title, callback] = node.arguments;
			const tuple = findTuple(node.callee.arguments[0], callback);
			if (tuple) {
				context.report({
					messageId: 'preferNamedTestCases',
					node: tuple,
				});
			}

			if (
				title?.type === 'Literal' &&
				typeof title.value === 'string' &&
				PLACEHOLDER.test(title.value)
			) {
				context.report({
					messageId: 'preferNamedPlaceholder',
					node: title,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Prefer an object with named properties over a positional tuple for each case of a test table, and a named placeholder over \`%s\` in its title.`,
		},
		messages: {
			preferNamedPlaceholder: `Name the value in the title, as in \`$name\`, instead of a positional placeholder such as \`%s\`.`,
			preferNamedTestCases: `Give each case named properties, as in \`it.for([{ input, expected }])\`, instead of a positional tuple.`,
		},
		type: 'suggestion',
	},
});
