import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isExpectCall } from '#/oxlint/utils/expect.ts';

function findLastMember(call: ESTree.CallExpression): ESTree.Node {
	let last: ESTree.Node = call;
	while (last.parent.type === 'MemberExpression' && last.parent.object === last) {
		last = last.parent;
	}

	return last;
}

function isCalledMatcher(node: ESTree.Node): boolean {
	return (
		node.type === 'MemberExpression' &&
		node.parent.type === 'CallExpression' &&
		node.parent.callee === node
	);
}

export const requireExpectMatcher = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isExpectCall(node)) return;

			if (node.arguments.length === 0) {
				context.report({
					messageId: 'requireArgument',
					node,
				});
				return;
			}

			const last = findLastMember(node);
			if (isCalledMatcher(last)) return;

			context.report({
				messageId: 'requireMatcher',
				node: last,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require each \`expect()\` to take a value and end in a called matcher, because an assertion without one checks nothing. It finds \`expect\` by name, so it also covers the one from the test context, which \`vitest/valid-expect\` misses.`,
		},
		messages: {
			requireArgument: `Pass the value to check to \`expect()\`. Without one, the matcher checks \`undefined\`.`,
			requireMatcher: `End the assertion with a called matcher, such as \`expect(value).toBe(1)\`. Without one, it checks nothing and the test always passes.`,
		},
		type: 'problem',
	},
});
