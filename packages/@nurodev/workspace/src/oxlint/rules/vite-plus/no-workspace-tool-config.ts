import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const TOOL_KEYS = new Set(['fmt', 'lint']);

/**
 * Finds the object a config file passes to `defineConfig`, directly or as the body of an
 * arrow function.
 */
function findConfigObject(program: ESTree.Program): ESTree.ObjectExpression | null {
	const exported = program.body.find(
		(statement) => statement.type === 'ExportDefaultDeclaration',
	);
	if (
		exported?.type !== 'ExportDefaultDeclaration' ||
		exported.declaration.type !== 'CallExpression'
	) {
		return null;
	}

	const [config] = exported.declaration.arguments;
	if (config?.type === 'ArrowFunctionExpression') {
		return config.body.type === 'ObjectExpression' ? config.body : null;
	}

	return config?.type === 'ObjectExpression' ? config : null;
}

export const noWorkspaceToolConfig = defineRule({
	create: (context) => ({
		Program: (node): void => {
			for (const property of findConfigObject(node)?.properties ?? []) {
				if (
					property.type !== 'Property' ||
					property.computed ||
					property.method
				) {
					continue;
				}

				const { key } = property;
				const name =
					key.type === 'Identifier'
						? key.name
						: key.type === 'Literal' && key.value;
				if (typeof name !== 'string' || !TOOL_KEYS.has(name)) {
					continue;
				}

				context.report({
					data: { key: name },
					messageId: 'noWorkspaceToolConfig',
					node: key,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Disallow format and lint configuration in a workspace \`vite.config.ts\`, so the root config applies the shared presets to the whole repository.`,
		},
		messages: {
			noWorkspaceToolConfig: `Remove \`{{key}}\`. The root \`vite.config.ts\` configures it for every workspace, so change the shared preset instead.`,
		},
		type: 'problem',
	},
});
