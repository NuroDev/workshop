import { defineRule } from 'vite-plus/lint/plugins';

export const noObjectSpread = defineRule({
	create: (context) => ({
		ObjectExpression: (node): void => {
			for (const property of node.properties) {
				if (property.type !== 'SpreadElement') {
					continue;
				}

				context.report({
					messageId: 'noObjectSpread',
					node: property,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Disallow spreading into an object literal.`,
		},
		messages: {
			noObjectSpread: `Do not spread into an object literal. Set each property explicitly.`,
		},
		type: 'suggestion',
	},
});
