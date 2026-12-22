import { defineRule } from 'vite-plus/lint/plugins';

import { getSeverity, isRuleEntry } from '#/oxlint/utils/rule-entry.ts';

export const requireGroupPrefix = defineRule({
	create: (context) => ({
		Property: (node): void => {
			if (node.computed || getSeverity(node.value) === null || !isRuleEntry(node)) {
				return;
			}

			const { key } = node;
			const name =
				key.type === 'Identifier'
					? key.name
					: key.type === 'Literal' && key.value;
			if (typeof name !== 'string' || name.includes('/')) return;

			context.report({
				data: {
					name,
				},
				messageId: 'requireGroupPrefix',
				node: key,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require each lint rule in a config to name the plugin that it comes from.`,
		},
		messages: {
			requireGroupPrefix: `Name the plugin that \`{{name}}\` comes from, as in \`eslint/id-length\`.`,
		},
		type: 'suggestion',
	},
});
