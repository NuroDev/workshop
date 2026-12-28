import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findProperty, isPresetMember } from '#/oxlint/utils/vite-config.ts';

type Options = Record<'buildTask', string>;

function hasTestServer(configPath: string): boolean {
	const manifest = new URL('package.json', pathToFileURL(configPath));
	return (
		existsSync(manifest) &&
		/"@cloudflare\/test-server"\s*:/u.test(readFileSync(manifest, 'utf8'))
	);
}

function isTestTask(node: ESTree.CallExpression): boolean {
	return (
		node.callee.type === 'MemberExpression' &&
		isPresetMember(node.callee.object, 'task') &&
		node.callee.property.type === 'Identifier' &&
		node.callee.property.name === 'test'
	);
}

function isBuiltFirst(task: ESTree.CallExpression, buildTask: string): boolean {
	const [options] = task.arguments;
	if (options?.type !== 'ObjectExpression') return false;

	const dependsOn = findProperty(options, 'dependsOn')?.value;
	return (
		dependsOn?.type === 'ArrayExpression' &&
		dependsOn.elements.some(
			(element) => element?.type === 'Literal' && element.value === buildTask,
		)
	);
}

export const requireBuildBeforeTest = defineRule({
	create: (context) => {
		if (!hasTestServer(context.filename)) return {};

		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Oxlint types options as JSON. The schema and the default options guarantee this shape.
		const [{ buildTask }] = context.options as [Options];

		return {
			CallExpression: (node): void => {
				if (!isTestTask(node) || isBuiltFirst(node, buildTask)) return;

				context.report({
					data: {
						buildTask,
					},
					messageId: 'missingBuild',
					node,
				});
			},
		};
	},
	meta: {
		defaultOptions: [
			{
				buildTask: 'task:build',
			},
		],
		docs: {
			description: `Require each \`vp.task.test()\` to depend on the build task in a workspace that uses \`@cloudflare/test-server\`, which starts the built Worker.`,
		},
		messages: {
			missingBuild: `Pass \`dependsOn: ['{{buildTask}}']\` to \`vp.task.test()\`. The tests of this workspace start the built Worker with \`@cloudflare/test-server\`, so without a build first they test the previous one.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					buildTask: {
						description: `Task that builds the Worker. Each test task must depend on it.`,
						type: 'string',
					},
				},
				type: 'object',
			},
		],
		type: 'problem',
	},
});
