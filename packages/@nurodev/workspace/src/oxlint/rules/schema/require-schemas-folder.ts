import { defineRule } from 'vite-plus/lint/plugins';

const SCHEMA_FOLDER = /[\\/]schemas[\\/]/u;
const SCHEMA_MODULE = /^(?:valibot|zod)(?:\/|$)/u;

export const requireSchemasFolder = defineRule({
	create: (context) => {
		if (SCHEMA_FOLDER.test(context.filename)) {
			return {};
		}

		return {
			ImportDeclaration: (node): void => {
				if (
					!SCHEMA_MODULE.test(node.source.value) ||
					node.importKind === 'type'
				) {
					return;
				}

				const isValueImport = node.specifiers.some(
					(specifier) =>
						specifier.type !== 'ImportSpecifier' ||
						specifier.importKind !== 'type',
				);
				if (!isValueImport) return;

				context.report({
					data: {
						module: node.source.value,
					},
					messageId: 'requireSchemasFolder',
					node: node.source,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require a schema to be built in a \`schemas\` folder, so every schema of a workspace is found in one place.`,
		},
		messages: {
			requireSchemasFolder: `Build the schema in a \`schemas\` folder and import it here. Only a file in that folder imports \`{{module}}\` as a value.`,
		},
		type: 'suggestion',
	},
});
