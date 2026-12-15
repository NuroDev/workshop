import { defineRule } from 'vite-plus/lint/plugins';

const TEST_MODULES = new Set(['vite-plus/test', 'vitest']);

export const preferTestContextExpect = defineRule({
	create: (context) => ({
		ImportDeclaration: (node): void => {
			if (!TEST_MODULES.has(node.source.value)) {
				return;
			}

			for (const specifier of node.specifiers) {
				if (
					specifier.type !== 'ImportSpecifier' ||
					specifier.imported.type !== 'Identifier' ||
					specifier.imported.name !== 'expect'
				) {
					continue;
				}

				context.report({
					messageId: 'preferTestContextExpect',
					node: specifier,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Prefer the \`expect\` of the test context over the imported one.`,
		},
		messages: {
			preferTestContextExpect: `Take \`expect\` from the test context, as in \`it('name', ({ expect }) => {})\`. The imported \`expect\` cannot tell concurrent tests apart.`,
		},
		type: 'suggestion',
	},
});
