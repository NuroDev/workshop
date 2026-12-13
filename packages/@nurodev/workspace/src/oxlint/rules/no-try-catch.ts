import { defineRule } from 'vite-plus/lint/plugins';

export const noTryCatch = defineRule({
	create: (context) => ({
		TryStatement: (node): void => {
			// A `try` with only a `finally` cleans up and lets the error pass.
			if (node.handler === null) {
				return;
			}

			context.report({
				messageId: 'noTryCatch',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`try\`/\`catch\`, so a function that can fail returns a \`Result\`.`,
		},
		messages: {
			noTryCatch: `Do not catch with \`try\`. Wrap the call in \`Result.try()\` or \`Result.tryPromise()\` from \`better-result\`, and return the \`Result\`.`,
		},
		type: 'suggestion',
	},
});
