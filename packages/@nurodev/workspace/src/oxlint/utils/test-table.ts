import type { ESTree } from 'vite-plus/lint/plugins';

const TABLE_METHODS = new Set(['each', 'for']);
const TEST_FUNCTIONS = new Set(['describe', 'it', 'test']);

/**
 * Tells whether a node is the call that takes the cases of a test table, such as
 * `it.for(cases)` or `describe.skip.each(cases)`.
 *
 * @param node Node to check
 * @returns Whether the node calls `each` or `for` on a test function
 */
export function isTableCall(node: ESTree.Node): node is ESTree.CallExpression {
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
