import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Finds the expression that a chain of calls and member accesses starts from.
 *
 * @param expression Last link of the chain, such as the outermost call
 * @returns The first link, such as the `z` of `z.object().optional()`
 */
export function getChainRoot(expression: ESTree.Node): ESTree.Node {
	let root = expression;
	while (root.type === 'CallExpression' || root.type === 'MemberExpression') {
		root = root.type === 'CallExpression' ? root.callee : root.object;
	}

	return root;
}

/**
 * Reads the name of the method that a call invokes, such as `get` for `app.get()`.
 *
 * @param call Call to read
 * @returns The method name, or `null` for a call that is not a plain method call
 */
export function getMethodName({ callee }: ESTree.CallExpression): string | null {
	return callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.property.type === 'Identifier'
		? callee.property.name
		: null;
}
