import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getMethodName } from '#/oxlint/utils/chain.ts';
import { isExpectCall } from '#/oxlint/utils/expect.ts';

const THROW_MATCHERS = new Set(['toThrow', 'toThrowError']);

function isNegated(member: ESTree.MemberExpression): boolean {
	return member.property.type === 'Identifier' && member.property.name === 'not';
}

function expectsThrow({ callee }: ESTree.CallExpression): boolean {
	let link: ESTree.Node = callee;
	while (link.type === 'MemberExpression') {
		if (isNegated(link)) return false;

		link = link.object;
	}

	return isExpectCall(link);
}

export const requireThrowMessage = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const method = getMethodName(node);
			if (
				method === null ||
				!THROW_MATCHERS.has(method) ||
				node.arguments.length > 0 ||
				!expectsThrow(node)
			) {
				return;
			}

			context.report({
				data: {
					method,
				},
				messageId: 'requireThrowMessage',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require \`toThrow()\` and \`toThrowError()\` to say which error they expect, because without an argument any error passes. It finds \`expect\` by name, so it also covers the one from the test context, which \`vitest/require-to-throw-message\` misses.`,
		},
		messages: {
			requireThrowMessage: `Pass the expected message or error class to \`{{method}}()\`. Without one, the test passes on any error, even an unrelated one.`,
		},
		type: 'problem',
	},
});
