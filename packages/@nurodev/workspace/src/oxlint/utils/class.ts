import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Finds the constructor that contains a node, directly or through a callback.
 *
 * @param node Node to start from
 * @returns The constructor, or `null` when the closest method is not one
 */
export function findConstructor(node: ESTree.Node): ESTree.Node | null {
	let current: ESTree.Node | null = node;
	while (current) {
		if (current.type === 'MethodDefinition') {
			return current.kind === 'constructor' ? current : null;
		}

		current = current.parent;
	}

	return null;
}
