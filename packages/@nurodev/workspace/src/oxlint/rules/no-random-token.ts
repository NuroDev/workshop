import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getMethodName } from '#/oxlint/utils/chain.ts';

function isMathRandom(node: ESTree.Node): boolean {
	return (
		node.type === 'CallExpression' &&
		node.callee.type === 'MemberExpression' &&
		node.callee.object.type === 'Identifier' &&
		node.callee.object.name === 'Math' &&
		getMethodName(node) === 'random'
	);
}

export const noRandomToken = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (callee.type !== 'MemberExpression') return;
			if (getMethodName(node) !== 'toString') return;
			if (!isMathRandom(callee.object)) return;

			context.report({
				messageId: 'noRandomToken',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`Math.random().toString()\`, which turns a predictable number into an ID or token.`,
		},
		messages: {
			noRandomToken: `\`Math.random()\` is predictable, so it cannot make an ID or token. Use \`crypto.randomUUID()\`, or fill a \`Uint8Array\` with \`crypto.getRandomValues()\`.`,
		},
		type: 'problem',
	},
});
