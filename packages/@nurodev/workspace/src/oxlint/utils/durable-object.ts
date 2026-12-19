import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Tells whether a call is `blockConcurrencyWhile()` on a Durable Object state, such as
 * `this.ctx.blockConcurrencyWhile()`.
 *
 * @param call Call to check
 * @returns Whether the call invokes a method named `blockConcurrencyWhile`
 */
export function isBlockConcurrencyWhile({ callee }: ESTree.CallExpression): boolean {
	return (
		callee.type === 'MemberExpression' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'blockConcurrencyWhile'
	);
}
