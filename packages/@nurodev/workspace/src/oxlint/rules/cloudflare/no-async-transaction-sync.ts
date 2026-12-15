import { defineRule } from 'vite-plus/lint/plugins';

import { getStorageMethod } from '#/oxlint/utils/durable-object.ts';

export const noAsyncTransactionSync = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (getStorageMethod(node) !== 'transactionSync') {
				return;
			}

			const [callback] = node.arguments;
			const isAsync = callback && 'async' in callback && callback.async;
			if (!isAsync) {
				return;
			}

			context.report({ messageId: 'noAsyncTransactionSync', node: callback });
		},
	}),
	meta: {
		docs: {
			description: `Disallow an async callback in \`transactionSync()\`, which commits before the callback settles.`,
		},
		messages: {
			noAsyncTransactionSync: `\`transactionSync()\` does not wait for an async callback, so a failure rolls nothing back. Make the callback synchronous, or use \`transaction()\`.`,
		},
		type: 'problem',
	},
});
