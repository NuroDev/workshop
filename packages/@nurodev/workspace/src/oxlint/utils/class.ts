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

/**
 * Finds the member of the innermost class around a node.
 *
 * @param node Node to start from
 * @returns The member, or `undefined` when the node is not inside a class
 */
export function findMember(node: ESTree.Node): ESTree.ClassElement | undefined {
	return findClassBody(node)?.body.find(
		(member) => member.start <= node.start && node.end <= member.end,
	);
}

/**
 * Finds the innermost class around a node.
 *
 * @param node Node to start from
 * @returns The class, or `undefined` when the node is not inside a class
 */
export function findClass(node: ESTree.Node): ESTree.Class | undefined {
	const owner = findClassBody(node)?.parent;
	return owner?.type === 'ClassDeclaration' || owner?.type === 'ClassExpression'
		? owner
		: undefined;
}
