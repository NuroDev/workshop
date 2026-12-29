import { defineRule } from 'vite-plus/lint/plugins';

import { getSeverity, isRuleEntry } from '#/oxlint/utils/rule-entry.ts';

export const requireRuleOffReason = defineRule({
	create: (context) => ({
		Property: (node): void => {
			if (getSeverity(node.value) !== 'off' || !isRuleEntry(node)) return;

			if (context.sourceCode.getCommentsBefore(node).length > 0) return;

			context.report({
				messageId: 'requireRuleOffReason',
				node: node.key,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a comment above each lint rule that a config turns off, saying why.`,
		},
		messages: {
			requireRuleOffReason: `Add a comment above this rule that says why it is off.`,
		},
		type: 'suggestion',
	},
});
