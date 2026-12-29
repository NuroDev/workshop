import { defineRule } from 'vite-plus/lint/plugins';

export const avoidReturningUndefined = defineRule({
	create: (context) => ({
		ReturnStatement: (node): void => {
			const { argument } = node;
			if (argument?.type !== 'Identifier' || argument.name !== 'undefined') return;

			context.report({
				fix: (fixer) => fixer.replaceText(node, 'return;'),
				messageId: 'avoidReturningUndefined',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`return undefined\`, which a bare \`return\` already says.`,
		},
		fixable: 'code',
		messages: {
			avoidReturningUndefined: `Use a bare \`return\`. When the function also returns a value, return \`null\` for the empty case instead.`,
		},
		type: 'suggestion',
	},
});
