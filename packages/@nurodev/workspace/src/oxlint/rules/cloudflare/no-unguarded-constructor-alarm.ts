import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findMember } from '#/oxlint/utils/class.ts';
import { getStorageMethod } from '#/oxlint/utils/durable-object.ts';

export const noUnguardedConstructorAlarm = defineRule({
	create: (context) => {
		const guarded = new Set<ESTree.Node>();

		return {
			CallExpression: (node): void => {
				const method = getStorageMethod(node);
				const member = findMember(node);
				if (
					member?.type !== 'MethodDefinition' ||
					member.kind !== 'constructor'
				) {
					return;
				}

				if (method === 'getAlarm') {
					guarded.add(member);
				}
				if (method !== 'setAlarm' || guarded.has(member)) {
					return;
				}

				context.report({ messageId: 'noUnguardedConstructorAlarm', node });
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
