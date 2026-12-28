import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findConstructor } from '#/oxlint/utils/class.ts';
import { getStorageMethod } from '#/oxlint/utils/durable-object.ts';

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
