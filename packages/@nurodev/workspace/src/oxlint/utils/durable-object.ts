import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Reads the method that a call invokes on the storage of a Durable Object.
 *
 * @param call Call to read
 * @returns The method name, such as `setAlarm` for `this.ctx.storage.setAlarm()`, or
 *   `null`
 */
export function getStorageMethod({ callee }: ESTree.CallExpression): string | null {
	if (
		callee.type !== 'MemberExpression' ||
		callee.property.type !== 'Identifier' ||
		callee.object.type !== 'MemberExpression' ||
		callee.object.property.type !== 'Identifier' ||
		callee.object.property.name !== 'storage'
	) {
		return null;
	}

	return callee.property.name;
}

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
