import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Lists the names that a top-level statement brings into the file, as an import or a
 * variable.
 */
function listNames(statement: ESTree.Node): Array<string> {
	if (statement.type === 'ImportDeclaration') {
		return statement.specifiers.map(({ local }) => local.name);
	}
	if (statement.type === 'VariableDeclaration') {
		return statement.declarations.flatMap(({ id }) =>
			id.type === 'Identifier' ? [id.name] : [],
		);
	}

	return [];
}

/**
 * Tells whether a type takes `typeof name` as an argument, as `z.infer<typeof
 * UserSchema>` does.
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

export const preferInferredSchemaType = defineRule({
	create: (context) => ({
		Program: (program): void => {
			const statements = program.body.map((statement) =>
				statement.type === 'ExportNamedDeclaration' && statement.declaration
					? statement.declaration
					: statement,
			);
			const names = new Set(statements.flatMap(listNames));

			for (const statement of statements) {
				if (
					statement.type !== 'TSInterfaceDeclaration' &&
					statement.type !== 'TSTypeAliasDeclaration'
				) {
					continue;
				}

				const { name } = statement.id;
				const schema = `${name}Schema`;
				if (!names.has(schema)) continue;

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
			description: `Require a type to derive from the schema named after it, as \`User\` derives from \`UserSchema\`, so the two cannot drift apart.`,
		},
		messages: {
			preferInferredSchemaType: `Derive \`{{name}}\` from \`{{schema}}\`, such as \`z.infer<typeof {{schema}}>\`. A type written by hand drifts from its schema.`,
		},
		type: 'problem',
	},
});
