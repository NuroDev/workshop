import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Matches a call that reads a schema instead of building one, such as
 * `UserSchema.parse(input)` or `z.toJSONSchema(UserSchema)`.
 */
const SCHEMA_CONSUMER_CALL =
	/^(?:(?:safe)?(?:parse|decode|encode)(?:Async)?|assert|flatten|getDefaults?|getFallbacks?|is|spa|summarize|\w+Error|\w*JSONSchema)$/iu;
const SCHEMA_MODULE = /^(?:valibot|zod)(?:\/|$)/u;
const SCHEMA_SUFFIX = /Schema$/u;

/**
 * Finds the identifier that a chain of calls and member accesses starts from.
 */
function getChainRoot(call: ESTree.CallExpression): ESTree.Node {
	let root: ESTree.Node = call;
	while (root.type === 'CallExpression' || root.type === 'MemberExpression') {
		root = root.type === 'CallExpression' ? root.callee : root.object;
	}

	return root;
}

function isSchemaConsumerCall({ callee }: ESTree.CallExpression): boolean {
	const name = callee.type === 'MemberExpression' ? callee.property : callee;
	return name.type === 'Identifier' && SCHEMA_CONSUMER_CALL.test(name.name);
}

export const requireSchemaSuffix = defineRule({
	create: (context) => {
		const roots = new Set<string>();

		return {
			ImportDeclaration: (node): void => {
				if (!SCHEMA_MODULE.test(node.source.value)) {
					return;
				}

				for (const specifier of node.specifiers) {
					roots.add(specifier.local.name);
				}
			},
			VariableDeclarator: (node): void => {
				const { id, init } = node;
				if (id.type !== 'Identifier' || init?.type !== 'CallExpression') {
					return;
				}

				const root = getChainRoot(init);
				if (root.type !== 'Identifier' || !roots.has(root.name)) {
					return;
				}

				if (isSchemaConsumerCall(init)) {
					return;
				}

				roots.add(id.name);
				if (SCHEMA_SUFFIX.test(id.name)) {
					return;
				}

				context.report({
					data: { name: id.name },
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
		messages: {
			requireSchemaSuffix: `Add a \`Schema\` suffix to \`{{name}}\`. A schema is named after the type derived from it, plus \`Schema\`.`,
		},
		type: 'suggestion',
	},
});
