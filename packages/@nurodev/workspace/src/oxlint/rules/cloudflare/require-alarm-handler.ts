import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findClass } from '#/oxlint/utils/class.ts';
import { getStorageMethod, isDurableObject } from '#/oxlint/utils/durable-object.ts';
import { listSuperclasses } from '#/oxlint/utils/superclass.ts';
import { getPropertyName } from '#/oxlint/utils/vite-config.ts';

export const requireAlarmHandler = defineRule({
	create: (context) => {
		const reported = new Set<ESTree.Class>();

		function hasAlarmHandler(node: ESTree.Class): boolean {
			const { text } = context.sourceCode;
			const isInherited = listSuperclasses(node, context.filename, text).some(
				(superclass) =>
					superclass.node.body.body.some(
						(member) =>
							'key' in member &&
							member.key.type === 'Identifier' &&
							member.key.name === 'alarm',
					),
			);

			return (
				isInherited ||
				node.body.body.some(
					(member) => 'key' in member && getPropertyName(member) === 'alarm',
				)
			);
		}

		return {
			CallExpression: (node): void => {
				if (getStorageMethod(node) !== 'setAlarm') {
					return;
				}

				const owner = findClass(node);
				if (
					owner === undefined ||
					owner.abstract ||
					reported.has(owner) ||
					!isDurableObject(owner, context) ||
					hasAlarmHandler(owner)
				) {
					return;
				}

				reported.add(owner);
				context.report({ messageId: 'requireAlarmHandler', node });
			},
		};
	},
	meta: {
		docs: {
			description: `Require an \`alarm()\` method in a Durable Object that calls \`setAlarm()\`.`,
		},
		messages: {
			requireAlarmHandler: `\`setAlarm()\` throws, because this Durable Object has no \`alarm()\` method. Add the method that the alarm runs.`,
		},
		type: 'problem',
	},
});
