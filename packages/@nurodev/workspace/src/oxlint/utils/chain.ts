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

/**
 * Reads the name that an expression ends in, such as `storage` for `this.ctx.storage`.
 *
 * @param expression An identifier or a member access
 * @returns The name, or `undefined` for another expression
 */
export function getLastName(expression: ESTree.Node): string | undefined {
	if (expression.type === 'Identifier') {
		return expression.name;
	}

	return expression.type === 'MemberExpression' &&
		expression.property.type === 'Identifier'
		? expression.property.name
		: undefined;
}
