import { defineRule } from 'vite-plus/lint/plugins';

export const noUnwrap = defineRule({
	create: (context) => {
		let hasResults = false;

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					!hasResults ||
					callee.type !== 'MemberExpression' ||
					callee.property.type !== 'Identifier' ||
					callee.property.name !== 'unwrap'
				) {
					return;
				}

				context.report({
					messageId: 'noUnwrap',
					node: callee.property,
				});
			},
			ImportDeclaration: (node): void => {
				if (node.source.value === 'better-result') {
					hasResults = true;
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow \`unwrap()\` in a file that uses \`better-result\`, because it throws the error that the \`Result\` was holding.`,
		},
		messages: {
			noUnwrap: `\`unwrap()\` throws when the \`Result\` holds an error. Handle both outcomes with \`match()\`, or fall back with \`unwrapOr()\`.`,
		},
		type: 'problem',
	},
});
