import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findConfigObject, findProperty } from '#/oxlint/utils/vite-config.ts';

const REQUIRED_TASKS = ['task:build', 'task:typecheck'];

function isTaskHelperCall(value: ESTree.Node): boolean {
	return (
		value.type === 'CallExpression' &&
		value.callee.type === 'MemberExpression' &&
		value.callee.object.type === 'Identifier' &&
		value.callee.object.name === 'task'
	);
}

/**
 * Finds the object literal that a config assigns to `run.tasks`.
 */
function findTasks(config: ESTree.ObjectExpression): ESTree.ObjectExpression | null {
	const run = findProperty(config, 'run')?.value;
	const tasks =
		run?.type === 'ObjectExpression' ? findProperty(run, 'tasks')?.value : null;

	return tasks?.type === 'ObjectExpression' ? tasks : null;
}

export const requireWorkspaceTasks = defineRule({
	create: (context) => ({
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
			for (const task of REQUIRED_TASKS) {
				if (tasks !== null && findProperty(tasks, task) !== null) {
					continue;
				}

				context.report({
					data: { task },
					messageId: 'missingTask',
					node: tasks ?? config,
				});
			}

			for (const property of tasks?.properties ?? []) {
				if (property.type !== 'Property' || isTaskHelperCall(property.value)) {
					continue;
				}

				context.report({
					messageId: 'preferTaskHelper',
					node: property.value,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require a workspace \`vite.config.ts\` to define the tasks the root scripts fan out to, each built with a \`task.*\` helper.`,
		},
		messages: {
			missingTask: `Define \`{{task}}\` under \`run.tasks\`. The root scripts run this task in every workspace.`,
			preferTaskHelper: `Build the task with a \`task.*\` helper from \`@nurodev/workspace/vite-plus\`, which owns the command, the cache and the dependency order.`,
			unreadableConfig: `Export \`defineConfig\` called with an object, or with an arrow function that returns an object, so the lint rules can read the config.`,
		},
		type: 'problem',
	},
});
