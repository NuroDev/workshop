import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Finds the body of the innermost class around a node.
 *
 * @param node Node to start from
 * @returns The class body, or `undefined` when the node is not inside a class
 */
export function findClassBody(node: ESTree.Node): ESTree.ClassBody | undefined {
	let current: ESTree.Node | null = node.parent;
	while (current) {
		if (current.type === 'ClassBody') {
			return current;
		}

		current = current.parent;
	}

	return undefined;
}
