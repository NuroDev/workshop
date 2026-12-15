import { defineRule } from 'vite-plus/lint/plugins';

const SCHEMA_FILE = /[\\/]src[\\/](?:.*[\\/])?schemas[\\/]/u;

export const noHandwrittenSchemaType = defineRule({
	create: (context) => {
		if (!SCHEMA_FILE.test(context.filename)) {
			return {};
		}

		return {
			TSInterfaceDeclaration: (node): void => {
				context.report({
					data: { name: node.id.name },
					messageId: 'noHandwrittenSchemaType',
					node: node.id,
				});
			},
			TSTypeAliasDeclaration: (node): void => {
				if (node.typeAnnotation.type !== 'TSTypeLiteral') {
					return;
				}

				context.report({
					data: { name: node.id.name },
					messageId: 'noHandwrittenSchemaType',
					node: node.id,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow an object type written by hand in a \`schemas\` folder, where the schema is the source of truth.`,
		},
		messages: {
			noHandwrittenSchemaType: `Define \`{{name}}Schema\` and derive \`{{name}}\` from it, so the type cannot drift from what is validated.`,
		},
		type: 'suggestion',
	},
});
