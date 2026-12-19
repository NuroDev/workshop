import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Finds the function that a node runs in.
 *
 * @param node Node to start from
 * @returns The closest function around the node, or `null` at the top level of a module
 */
export function findFunction(node: ESTree.Node): ESTree.Node | null {
	let current = node.parent;
	while (current) {
		if (
			current.type === 'ArrowFunctionExpression' ||
			current.type === 'FunctionDeclaration' ||
			current.type === 'FunctionExpression'
		) {
			return current;
		}

		current = current.parent;
	}

	return null;
}
