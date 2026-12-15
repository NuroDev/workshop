import { defineRule } from 'vite-plus/lint/plugins';

import { findEnclosingStep } from '#/oxlint/utils/workflow.ts';

export const noThrow = defineRule({
	create: (context) => ({
		ThrowStatement: (node): void => {
			// A Workflow retries a step that throws, and saves a `Result` as a success.
			if (findEnclosingStep(node) !== undefined) {
				return;
			}

			context.report({
				messageId: 'noThrow',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`throw\`, so a function that can fail returns a \`Result\`. A Workflow step is exempt, because it fails by throwing.`,
		},
		messages: {
			noThrow: `Do not throw. Return \`Result.err(error)\` from \`better-result\`, so the caller handles the failure.`,
		},
		type: 'suggestion',
	},
});
