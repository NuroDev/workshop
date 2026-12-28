import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getChainRoot } from '#/oxlint/utils/chain.ts';
import { renameDeclaration } from '#/oxlint/utils/rename.ts';

const SCHEMA_CONSUMER_CALL =
	/^(?:(?:safe)?(?:parse|decode|encode)(?:Async)?|assert|flatten|getDefaults?|getFallbacks?|is|spa|summarize|\w+Error|\w*JSONSchema)$/iu;
const SCHEMA_MODULE = /^(?:valibot|zod)(?:\/|$)/u;
const SCHEMA_SUFFIX = /schema$/iu;

function isSchemaConsumerCall({ callee }: ESTree.CallExpression): boolean {
	const name = callee.type === 'MemberExpression' ? callee.property : callee;
	return name.type === 'Identifier' && SCHEMA_CONSUMER_CALL.test(name.name);
}

export const requireSchemaSuffix = defineRule({
	create: (context) => {
		const roots = new Set<string>();

		return {
			ImportDeclaration: (node): void => {
				if (!SCHEMA_MODULE.test(node.source.value)) return;

				for (const specifier of node.specifiers) {
					roots.add(specifier.local.name);
				}
			},
			VariableDeclarator: (node): void => {
				const { id, init } = node;
				if (id.type !== 'Identifier' || init?.type !== 'CallExpression') return;

				const root = getChainRoot(init);
				if (root.type !== 'Identifier' || !roots.has(root.name)) return;

				if (isSchemaConsumerCall(init)) return;

				roots.add(id.name);
				if (id.name.endsWith('Schema')) return;

				context.report({
					data: {
						name: id.name,
					},
					fix: renameDeclaration(
						context,
						id,
						SCHEMA_SUFFIX.test(id.name) ? null : `${id.name}Schema`,
					),
					messageId: 'requireSchemaSuffix',
					node: id,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require a \`Schema\` suffix on the name of a schema, so the schema and the type derived from it have distinct names.`,
		},
		fixable: 'code',
		messages: {
			requireSchemaSuffix: `Add a \`Schema\` suffix to \`{{name}}\`. A schema is named after the type derived from it, plus \`Schema\`.`,
		},
		type: 'suggestion',
	},
});
