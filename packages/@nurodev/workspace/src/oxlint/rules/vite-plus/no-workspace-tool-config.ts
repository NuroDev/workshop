import { defineRule } from 'vite-plus/lint/plugins';

import { findConfigObject, findProperty } from '#/oxlint/utils/vite-config.ts';

const TOOL_KEYS = ['fmt', 'lint'];

export const noWorkspaceToolConfig = defineRule({
	create: (context) => ({
		Program: (node): void => {
			const config = findConfigObject(node);
			if (config === null) {
				return;
			}

			for (const key of TOOL_KEYS) {
				const property = findProperty(config, key);
				if (property === null) {
					continue;
				}

				context.report({
					data: {
						key,
					},
					messageId: 'noWorkspaceToolConfig',
					node: property.key,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Disallow format and lint configuration in a workspace \`vite.config.ts\`, so the root config applies the shared presets to the whole repository.`,
		},
		messages: {
			noWorkspaceToolConfig: `Remove \`{{key}}\`. The root \`vite.config.ts\` configures it for every workspace, so change the shared preset instead.`,
		},
		type: 'problem',
	},
});
