import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Finds the expression that a chain of calls and member accesses starts from.
 *
 * @param expression Last link of the chain, such as the outermost call
 * @returns The first link, such as the `new Hono()` of `new Hono().get().post()`
 */
export function getChainRoot(expression: ESTree.Node): ESTree.Node {
	let root = expression;
	while (root.type === 'CallExpression' || root.type === 'MemberExpression') {
		root = root.type === 'CallExpression' ? root.callee : root.object;
	}

	return root;
}
