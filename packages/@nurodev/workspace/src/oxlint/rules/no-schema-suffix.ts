import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Matches a call such as `z.toJSONSchema(User)`, which returns a JSON Schema document.
 */
const JSON_SCHEMA_CALL = /JSONSchema$/iu;
const SCHEMA_MODULE = /^(?:valibot|zod)(?:\/|$)/u;
const SCHEMA_SUFFIX = /._?schema$/iu;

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

function isJsonSchemaCall({ callee }: ESTree.CallExpression): boolean {
	const name = callee.type === 'MemberExpression' ? callee.property : callee;
	return name.type === 'Identifier' && JSON_SCHEMA_CALL.test(name.name);
}

export const noSchemaSuffix = defineRule({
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

				roots.add(id.name);
				if (!SCHEMA_SUFFIX.test(id.name) || isJsonSchemaCall(init)) {
					return;
				}

				context.report({
					data: { name: id.name },
					messageId: 'noSchemaSuffix',
					node: id,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a \`Schema\` suffix on the name of a schema, so the schema and its type share one name.`,
		},
		messages: {
			noSchemaSuffix: `Drop the \`Schema\` suffix from \`{{name}}\`. A schema and the type derived from it share one PascalCase name.`,
		},
		type: 'suggestion',
	},
});
