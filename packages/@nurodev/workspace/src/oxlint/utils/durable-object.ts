import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';
import { getSuperclass, listSuperclasses } from '#/oxlint/utils/superclass.ts';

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

/**
 * Tells whether a class is a Durable Object, directly or through the classes of this
 * repository that it inherits from.
 *
 * @param node Class to check
 * @param file The linted file, which is the context of a rule
 * @returns Whether the class extends `DurableObject`
 */
export function isDurableObject(
	node: ESTree.Class,
	file: { filename: string; sourceCode: { text: string } },
): boolean {
	return (
		getSuperclass(node)?.name === 'DurableObject' ||
		listSuperclasses(node, file.filename, file.sourceCode.text).some(
			(superclass) => getSuperclass(superclass.node)?.name === 'DurableObject',
		)
	);
}
