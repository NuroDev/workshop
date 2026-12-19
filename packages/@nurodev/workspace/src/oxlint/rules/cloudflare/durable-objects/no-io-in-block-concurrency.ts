import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isBlockConcurrencyWhile, isIoCall } from '#/oxlint/utils/durable-object.ts';

/**
 * Tells whether a node runs inside the callback that `blockConcurrencyWhile()` receives.
 */
function isInsideBlockConcurrency(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node;
	while (current) {
		const parent: ESTree.Node | null = current.parent;
		if (
			parent?.type === 'CallExpression' &&
			parent.arguments[0] === current &&
			isBlockConcurrencyWhile(parent)
		) {
			return true;
		}

		current = parent;
	}

	return false;
}

export const noIoInBlockConcurrency = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isIoCall(node)) return;
			if (!isInsideBlockConcurrency(node)) return;

			context.report({
				messageId: 'noIoInBlockConcurrency',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`fetch()\`, \`safeFetch()\` or a call on a binding inside a \`blockConcurrencyWhile()\` callback, because it holds every request back while the I/O runs.`,
		},
		messages: {
			noIoInBlockConcurrency: `\`blockConcurrencyWhile()\` holds back every other request to this Durable Object until its callback finishes, so this I/O holds the lock for as long as it takes. Keep the callback to storage, and do the I/O after it.`,
		},
		type: 'problem',
	},
});
