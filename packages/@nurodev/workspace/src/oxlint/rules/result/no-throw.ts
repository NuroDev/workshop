import { defineRule } from 'vite-plus/lint/plugins';

import { findStepCallback } from '#/oxlint/utils/workflow.ts';

export const noThrow = defineRule({
	create: (context) => ({
		ThrowStatement: (node): void => {
			// A Workflow step retries only when its callback throws.
			if (findStepCallback(node) !== null) return;

			context.report({
				messageId: 'noThrow',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`throw\`, so a function that can fail returns a \`Result\`. A \`step.do()\` callback of a Workflow may throw, because a throw is how a step fails and retries.`,
		},
		messages: {
			noThrow: `Do not throw. Return \`Result.err(error)\` from \`better-result\`, so the caller handles the failure.`,
		},
		type: 'suggestion',
	},
});
