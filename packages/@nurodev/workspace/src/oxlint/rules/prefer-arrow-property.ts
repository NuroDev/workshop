import { defineRule } from 'vite-plus/lint/plugins';

export const preferArrowProperty = defineRule({
	create: (context) => ({
		Property: (node): void => {
			if (node.kind !== 'init' || node.value.type !== 'FunctionExpression') {
				return;
			}

			// A generator has no arrow form.
			if (node.value.generator) {
				return;
			}

			context.report({
				messageId: 'preferArrowProperty',
				node: node.key,
			});
		},
	}),
	meta: {
		docs: {
			description: `Prefer an arrow function over a method or a \`function\` expression as an object property.`,
		},
		messages: {
			preferArrowProperty: `Write this property as an arrow function, as in \`key: () => {}\`.`,
		},
		type: 'suggestion',
	},
});
