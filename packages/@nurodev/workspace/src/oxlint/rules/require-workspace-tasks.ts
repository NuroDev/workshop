import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import {
	findConfigObject,
	findObject,
	findProperty,
	hasSibling,
	isWorkspaceViteConfig,
} from '#/oxlint/utils/vite-config.ts';

const REQUIRED_TASKS = ['task:build', 'task:typecheck'];
const TEST_TASK = 'task:test';
const TEST_PROJECT = '__tests__/tsconfig.json';

function isTaskHelperCall(value: ESTree.Expression): value is ESTree.CallExpression {
	return (
		value.type === 'CallExpression' &&
		value.callee.type === 'MemberExpression' &&
		value.callee.object.type === 'Identifier' &&
		value.callee.object.name === 'task'
	);
}

/**
 * Tells whether a `task.typecheck()` call lists the tsconfig of the tests in `projects`.
 */
function hasTestProject(call: ESTree.CallExpression): boolean {
	const [options] = call.arguments;
	if (options?.type !== 'ObjectExpression') {
		return false;
	}

	const projects = findProperty(options, 'projects')?.value;
	return (
		projects?.type === 'ArrayExpression' &&
		projects.elements.some(
			(element) => element?.type === 'Literal' && element.value === TEST_PROJECT,
		)
	);
}

export const requireWorkspaceTasks = defineRule({
	create: (context) => {
		if (!isWorkspaceViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const config = findConfigObject(node);
				if (config === undefined) {
					context.report({ messageId: 'unreadableConfig', node });
					return;
				}

				const hasTests = hasSibling(context.filename, '__tests__');
				if (hasTests && !hasSibling(context.filename, TEST_PROJECT)) {
					context.report({ messageId: 'missingTestTsconfig', node: config });
				}

				const tasks = findObject(config, ['run', 'tasks']);
				const required = hasTests
					? [...REQUIRED_TASKS, TEST_TASK]
					: REQUIRED_TASKS;
				for (const task of required) {
					if (tasks !== undefined && findProperty(tasks, task) !== undefined) {
						continue;
					}

					context.report({
						data: { task },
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

				const typecheck = tasks && findProperty(tasks, 'task:typecheck')?.value;
				if (!hasTests || !typecheck || !isTaskHelperCall(typecheck)) {
					return;
				}
				if (hasTestProject(typecheck)) {
					return;
				}

				context.report({ messageId: 'missingTestProject', node: typecheck });
			},
		};
	},
	meta: {
		docs: {
			description: `Require a workspace \`vite.config.ts\` to define the tasks the root scripts fan out to, each built with a \`task.*\` helper.`,
		},
		messages: {
			missingTask: `Define \`{{task}}\` under \`run.tasks\`. The root scripts run this task in every workspace.`,
			missingTestProject: `List \`${TEST_PROJECT}\` in \`projects\`, so \`task:typecheck\` checks the tests.`,
			missingTestTsconfig: `Create \`${TEST_PROJECT}\` that extends \`@nurodev/workspace/tsconfig.json\`, so the tests are typechecked.`,
			preferTaskHelper: `Build the task with a \`task.*\` helper from \`@nurodev/workspace/vite-plus\`, which owns the command, the cache and the dependency order.`,
			unreadableConfig: `Export \`defineConfig\` called with an object, or with an arrow function that returns an object, so the lint rules can read the config.`,
		},
		type: 'problem',
	},
});
