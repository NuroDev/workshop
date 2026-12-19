import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findConstructor } from '#/oxlint/utils/class.ts';

function isBlockConcurrencyWhile({ callee }: ESTree.CallExpression): boolean {
	return (
		callee.type === 'MemberExpression' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'blockConcurrencyWhile'
	);
}

export const noBlockConcurrencyOutsideConstructor = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isBlockConcurrencyWhile(node) || findConstructor(node) !== null) return;

			context.report({
				messageId: 'noBlockConcurrencyOutsideConstructor',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`blockConcurrencyWhile()\` outside the constructor, because it blocks every request while it runs and caps throughput.`,
		},
		messages: {
			noBlockConcurrencyOutsideConstructor: `\`blockConcurrencyWhile()\` holds back every other request to this Durable Object until it finishes. Keep it to one-time setup in the constructor. Write to storage directly, because output gates already keep a write consistent, or use \`transactionSync()\` for an atomic read and write.`,
		},
		type: 'problem',
	},
});
