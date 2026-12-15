import { defineRule } from 'vite-plus/lint/plugins';

export const noThrow = defineRule({
	create: (context) => ({
		ThrowStatement: (node): void => {
			context.report({
				messageId: 'noThrow',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`throw\`, so a function that can fail returns a \`Result\`.`,
		},
		messages: {
			noThrow: `Do not throw. Return \`Result.err(error)\` from \`better-result\`, so the caller handles the failure.`,
		},
		type: 'suggestion',
	},
});
