import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findClass } from '#/oxlint/utils/class.ts';
import { getStorageMethod } from '#/oxlint/utils/durable-object.ts';

/**
 * Tells whether a class extends `DurableObject` itself, so it cannot inherit `alarm()`
 * from a parent of its own.
 */
function extendsDurableObject({ superClass }: ESTree.Class): boolean {
	return superClass?.type === 'Identifier' && superClass.name === 'DurableObject';
}

function hasAlarmHandler({ body }: ESTree.Class): boolean {
	return body.body.some(
		(member) =>
			(member.type === 'MethodDefinition' ||
				member.type === 'PropertyDefinition') &&
			!member.static &&
			member.key.type === 'Identifier' &&
			member.key.name === 'alarm',
	);
}

export const requireAlarmHandler = defineRule({
	create: (context) => {
		const reported = new Set<ESTree.Class>();

		return {
			CallExpression: (node): void => {
				if (getStorageMethod(node) !== 'setAlarm') return;

				const owner = findClass(node);
				if (owner === null || reported.has(owner)) return;
				if (!extendsDurableObject(owner) || hasAlarmHandler(owner)) return;

				reported.add(owner);
				context.report({
					messageId: 'requireAlarmHandler',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require a Durable Object that calls \`setAlarm()\` to define \`alarm()\`, so the alarm has a handler to run.`,
		},
		messages: {
			requireAlarmHandler: `This Durable Object sets an alarm but defines no \`alarm()\` method, so the alarm wakes it with nothing to run. Add \`async alarm()\`, or remove the alarm.`,
		},
		type: 'problem',
	},
});
