import { defineRule } from 'vite-plus/lint/plugins';

import { isInsideResultCallback } from '#/oxlint/utils/result.ts';
import { findEnclosingStep } from '#/oxlint/utils/workflow.ts';

export const noUnwrappedFetch = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (node.callee.type !== 'Identifier' || node.callee.name !== 'fetch') {
				return;
			}
			if (isInsideResultCallback(node) || findEnclosingStep(node) !== undefined) {
				return;
			}

			context.report({ messageId: 'noUnwrappedFetch', node: node.callee });
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`fetch()\` outside a \`Result.tryPromise\` callback, because it rejects when the network fails. A Workflow step is exempt, because it fails by rejecting.`,
		},
		messages: {
			noUnwrappedFetch: `\`fetch()\` rejects when the network fails. Call it inside a \`Result.tryPromise\` callback, so the function returns a \`Result\`.`,
		},
		type: 'problem',
	},
});
