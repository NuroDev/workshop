import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Reads the method that a call invokes on the storage of a Durable Object, such as
 * `setAlarm` for `this.ctx.storage.setAlarm()`.
 */
function getStorageMethod({ callee }: ESTree.CallExpression): string | null {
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
 * Finds the constructor that contains a node, directly or through a callback.
 */
function findConstructor(node: ESTree.Node): ESTree.Node | null {
	let current: ESTree.Node | null = node;
	while (current) {
		if (current.type === 'MethodDefinition') {
			return current.kind === 'constructor' ? current : null;
		}

		current = current.parent;
	}

	return null;
}

export const noUnguardedConstructorAlarm = defineRule({
	create: (context) => {
		const guarded = new Set<ESTree.Node>();

		return {
			CallExpression: (node): void => {
				const method = getStorageMethod(node);
				if (method !== 'getAlarm' && method !== 'setAlarm') return;

				const owner = findConstructor(node);
				if (owner === null) return;

				if (method === 'getAlarm') {
					guarded.add(owner);
					return;
				}
				if (guarded.has(owner)) return;

				context.report({
					messageId: 'noUnguardedConstructorAlarm',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow \`setAlarm()\` in a constructor that does not call \`getAlarm()\` first, so a Durable Object that wakes up keeps its alarm.`,
		},
		messages: {
			noUnguardedConstructorAlarm: `The constructor also runs when the Durable Object wakes up, and this call replaces the alarm that is already set. Call \`getAlarm()\` first, and set an alarm only when it returns \`null\`.`,
		},
		type: 'problem',
	},
});
