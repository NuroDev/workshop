import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import {
	findConfigObject,
	findProperty,
	isPresetMember,
} from '#/oxlint/utils/vite-config.ts';

type Options = Record<'tasks', Array<string>>;

function isTaskHelperCall(value: ESTree.Node): boolean {
	return (
		value.type === 'CallExpression' &&
		value.callee.type === 'MemberExpression' &&
		isPresetMember(value.callee.object, 'task')
	);
}

function findTasks(config: ESTree.ObjectExpression): ESTree.ObjectExpression | null {
	const run = findProperty(config, 'run')?.value;
	const tasks =
		run?.type === 'ObjectExpression' ? findProperty(run, 'tasks')?.value : null;

	return tasks?.type === 'ObjectExpression' ? tasks : null;
}

export const requireWorkspaceTasks = defineRule({
	create: (context) => {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Oxlint types options as JSON. The schema and the default options guarantee this shape.
		const [{ tasks: requiredTasks }] = context.options as [Options];

		return {
			Program: (node): void => {
				const config = findConfigObject(node);
				if (config === null) {
					context.report({
						messageId: 'unreadableConfig',
						node,
					});
					return;
				}

				const tasks = findTasks(config);
				for (const task of requiredTasks) {
					if (tasks !== null && findProperty(tasks, task) !== null) {
						continue;
					}

					context.report({
						data: {
							task,
						},
						messageId: 'missingTask',
						node: tasks ?? config,
					});
				}

				for (const property of tasks?.properties ?? []) {
					if (
						property.type !== 'Property' ||
						isTaskHelperCall(property.value)
					) {
						continue;
					}

					context.report({
						messageId: 'preferTaskHelper',
						node: property.value,
					});
				}
			},
		};
	},
	meta: {
		defaultOptions: [
			{
				tasks: ['task:build', 'task:dev', 'task:typecheck'],
			},
		],
		docs: {
			description: `Require a workspace \`vite.config.ts\` to define the tasks the root scripts fan out to, each built with a \`vp.task.*\` helper.`,
		},
		messages: {
			missingTask: `Define \`{{task}}\` under \`run.tasks\`. The root scripts run this task in every workspace.`,
			preferTaskHelper: `Build the task with a \`vp.task.*\` helper with \`import * as vp from '@nurodev/workspace/vite-plus'\`. The helper owns the command, the cache and the dependency order.`,
			unreadableConfig: `Export \`defineConfig\` called with an object, or with an arrow function that returns an object, so the lint rules can read the config.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					tasks: {
						description:
							'Tasks that the config must define. Replaces the default list.',
						items: {
							type: 'string',
						},
						type: 'array',
					},
				},
				type: 'object',
			},
		],
		type: 'problem',
	},
});
