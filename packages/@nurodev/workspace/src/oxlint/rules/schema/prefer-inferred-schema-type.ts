import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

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

/**
 * Checks for a type such as `z.infer<typeof UserSchema>`, which takes `typeof name` as an
 * argument.
 */
function isDerivedFrom(type: ESTree.TSType, name: string): boolean {
	if (type.type !== 'TSTypeReference' || !type.typeArguments) {
		return false;
	}

	return type.typeArguments.params.some(
		(argument) =>
			argument.type === 'TSTypeQuery' &&
			argument.exprName.type === 'Identifier' &&
			argument.exprName.name === name,
	);
}

/**
 * Collects the top-level schemas of a file.
 *
 * A schema is a variable initialized by a call chain that starts from a `zod` or
 * `valibot` import, or from another schema, such as `UserSchema.extend({})`. An import
 * from another module whose name ends in `Schema` is a schema too.
 */
function getSchemaNames(statements: Array<ESTree.Node>): Set<string> {
	const roots = new Set<string>();
	const schemas = new Set<string>();

	for (const statement of statements) {
		if (statement.type === 'ImportDeclaration') {
			const isSchemaModule = SCHEMA_MODULE.test(statement.source.value);
			const imported = statement.specifiers.map(({ local }) => local.name);
			const importedSchemas = isSchemaModule
				? []
				: imported.filter((name) => SCHEMA_SUFFIX.test(name));
			for (const name of isSchemaModule ? imported : importedSchemas) {
				roots.add(name);
			}
			for (const name of importedSchemas) {
				schemas.add(name);
			}
		}

		if (statement.type !== 'VariableDeclaration') {
			continue;
		}

		for (const { id, init } of statement.declarations) {
			if (id.type !== 'Identifier' || init?.type !== 'CallExpression') {
				continue;
			}

			const root = getChainRoot(init);
			if (root.type !== 'Identifier' || !roots.has(root.name)) {
				continue;
			}

			roots.add(id.name);
			schemas.add(id.name);
		}
	}

	return schemas;
}

export const preferInferredSchemaType = defineRule({
	create: (context) => ({
		Program: (program): void => {
			const statements = program.body.map((statement) =>
				statement.type === 'ExportNamedDeclaration' &&
				statement.declaration !== null
					? statement.declaration
					: statement,
			);
			const schemas = getSchemaNames(statements);

			for (const statement of statements) {
				if (
					statement.type !== 'TSInterfaceDeclaration' &&
					statement.type !== 'TSTypeAliasDeclaration'
				) {
					continue;
				}

				const { name } = statement.id;
				const schema = `${name}Schema`;
				if (!schemas.has(schema)) {
					continue;
				}

				if (
					statement.type === 'TSTypeAliasDeclaration' &&
					isDerivedFrom(statement.typeAnnotation, schema)
				) {
					continue;
				}

				context.report({
					data: { name, schema },
					messageId: 'preferInferredSchemaType',
					node: statement.id,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require a type to derive from the schema named after it, as \`User\` derives from \`UserSchema\`.`,
		},
		messages: {
			preferInferredSchemaType: `Derive the type \`{{name}}\` from the schema \`{{schema}}\`, as in \`z.infer<typeof {{schema}}>\` or \`v.InferOutput<typeof {{schema}}>\`.`,
		},
		type: 'suggestion',
	},
});
