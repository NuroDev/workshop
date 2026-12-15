import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';

/**
 * Reads the method that a call invokes on the storage of a Durable Object, such as
 * `setAlarm` for `this.ctx.storage.setAlarm()`.
 *
 * @param call Call to read
 * @returns The name of the method, or `undefined` for a call of another object
 */
export function getStorageMethod(call: ESTree.CallExpression): string | undefined {
	const { callee } = call;
	return callee.type === 'MemberExpression' &&
		!callee.computed &&
		getLastName(callee.object) === 'storage'
		? getLastName(callee)
		: undefined;
}
