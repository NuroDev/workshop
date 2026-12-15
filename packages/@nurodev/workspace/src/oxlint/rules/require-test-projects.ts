import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import {
	findConfigObject,
	findObject,
	findProperty,
	isRootViteConfig,
} from '#/oxlint/utils/vite-config.ts';
import { listWorkspaces } from '#/oxlint/utils/workspace.ts';

export const requireTestProjects = defineRule({
	create: (context) => {
		if (!isRootViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const config = findConfigObject(node);
				const test = config && findObject(config, ['test']);
				const projects = test && findProperty(test, 'projects')?.value;
				const elements =
					projects?.type === 'ArrayExpression' ? projects.elements : [];
				const listed = elements.flatMap((element) =>
					element?.type === 'Literal' && typeof element.value === 'string'
						? [{ element, workspace: element.value }]
						: [],
				);

				const root = new URL('.', pathToFileURL(context.filename));
				const tested = new Set(
					listWorkspaces(root).filter((workspace) =>
						existsSync(new URL(`${workspace}/__tests__`, root)),
					),
				);
				const missing = tested.difference(
					new Set(listed.map(({ workspace }) => workspace)),
				);
				for (const workspace of missing) {
					context.report({
						data: { workspace },
						messageId: 'missingProject',
						node: projects ?? test ?? config ?? node,
					});
				}

				for (const { element, workspace } of listed) {
					if (tested.has(workspace)) {
						continue;
					}

					context.report({
						data: { workspace },
						messageId: 'staleProject',
						node: element,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require the root \`vite.config.ts\` to list each workspace that has a \`__tests__\` folder in \`test.projects\`, and no other, so \`pnpm test\` runs every test.`,
		},
		messages: {
			missingProject: `Add '{{workspace}}' to \`test.projects\`. The workspace has a \`__tests__\` folder, and \`pnpm test\` skips it until it is listed.`,
			staleProject: `Remove '{{workspace}}' from \`test.projects\`. It is not a workspace that has a \`__tests__\` folder.`,
		},
		type: 'problem',
	},
});
