import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Finds the method that contains a node, directly or through a callback.
 *
 * @param node Node to start from
 * @returns The closest method around the node, or `null` outside a method
 */
export function findMethod(node: ESTree.Node): ESTree.MethodDefinition | null {
	let current: ESTree.Node | null = node;
	while (current) {
		if (current.type === 'MethodDefinition') return current;

		current = current.parent;
	}

	return null;
}

/**
 * Finds the constructor that contains a node, directly or through a callback.
 *
 * @param node Node to start from
 * @returns The constructor, or `null` when the closest method is not one
 */
export function findConstructor(node: ESTree.Node): ESTree.MethodDefinition | null {
	const method = findMethod(node);
	return method?.kind === 'constructor' ? method : null;
}

/**
 * Finds the class that contains a node, at any depth.
 *
 * @param node Node to start from
 * @returns The closest class around the node, or `null` outside a class
 */
export function findClass(node: ESTree.Node): ESTree.Class | null {
	let current = node.parent;
	while (current) {
		if (current.type === 'ClassDeclaration' || current.type === 'ClassExpression') {
			return current;
		}

		current = current.parent;
	}

	return null;
}
