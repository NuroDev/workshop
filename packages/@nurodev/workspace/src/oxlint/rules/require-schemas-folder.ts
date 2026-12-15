import { defineRule } from 'vite-plus/lint/plugins';

const SCHEMA_FILE = /[\\/]src[\\/](?:.*[\\/])?schemas[\\/]/u;
const SCHEMA_MODULE = /^(?:valibot|zod)(?:\/|$)/u;
const SOURCE_FILE = /[\\/]src[\\/]/u;

export const requireSchemasFolder = defineRule({
	create: (context) => {
		if (!SOURCE_FILE.test(context.filename) || SCHEMA_FILE.test(context.filename)) {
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
				if (!isValueImport) {
					return;
				}

				context.report({
					data: { module: node.source.value },
					messageId: 'requireSchemasFolder',
					node: node.source,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require source code to build a schema in a \`schemas\` folder, where a type cannot be written by hand beside it.`,
		},
		messages: {
			requireSchemasFolder: `Build the schema in a \`schemas\` folder and import it here. Only a file in that folder imports \`{{module}}\` as a value.`,
		},
		type: 'suggestion',
	},
});
