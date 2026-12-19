import { defineRule } from 'vite-plus/lint/plugins';

import { isInsideResultCallback } from '#/oxlint/utils/result.ts';

export const noUnsafeFetch = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'Identifier' ||
				callee.name !== 'fetch' ||
				isInsideResultCallback(node)
			) {
				return;
			}

			context.report({
				messageId: 'noUnsafeFetch',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow the global \`fetch\` outside a \`Result.tryPromise\` callback, because it rejects on a network failure.`,
		},
		messages: {
			noUnsafeFetch: `\`fetch()\` rejects on a network failure. Use \`safeFetch()\` from \`@nurodev/workers-utils/fetch\`, or call it inside a \`Result.tryPromise\` callback.`,
		},
		type: 'problem',
	},
});
