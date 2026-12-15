import { defineRule } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';
import { findClass } from '#/oxlint/utils/class.ts';
import { isDurableObject } from '#/oxlint/utils/durable-object.ts';

export const noDurableObjectInterval = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			const isGlobal =
				callee.type === 'Identifier' ||
				(callee.type === 'MemberExpression' &&
					getLastName(callee.object) === 'globalThis');
			if (!isGlobal || getLastName(callee) !== 'setInterval') {
				return;
			}

			const owner = findClass(node);
			if (owner === undefined || !isDurableObject(owner, context)) {
				return;
			}

			context.report({ messageId: 'noDurableObjectInterval', node });
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`setInterval()\` in a Durable Object, because the timer prevents hibernation and does not survive a restart.`,
		},
		messages: {
			noDurableObjectInterval: `This timer keeps the Durable Object from hibernating, and a restart loses it. Use \`setAlarm()\`, and set the next alarm in \`alarm()\`.`,
		},
		type: 'problem',
	},
});
