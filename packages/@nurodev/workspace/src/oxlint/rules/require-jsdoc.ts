import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isPublicFile } from '#/oxlint/utils/module-graph.ts';

interface Documentable {
	kind: 'class' | 'function';
	/**
	 * Binding name, or `undefined` for an anonymous default export.
	 */
	name: string | undefined;
	node: ESTree.Node;
}

function getKind(node: ESTree.Node): Documentable['kind'] | undefined {
	switch (node.type) {
		case 'ArrowFunctionExpression':
		case 'FunctionDeclaration':
		case 'FunctionExpression':
		case 'TSDeclareFunction': {
			return 'function';
		}
		case 'ClassDeclaration':
		case 'ClassExpression': {
			return 'class';
		}
		default: {
			return undefined;
		}
	}
}

/**
 * Lists the functions and classes that a top-level statement declares.
 *
 * A variable counts when its initializer is a function or a class.
 */
function getDocumentables(declaration: ESTree.Node): Array<Documentable> {
	if (declaration.type === 'VariableDeclaration') {
		return declaration.declarations.flatMap((declarator) => {
			const kind = declarator.init === null ? undefined : getKind(declarator.init);

			return kind !== undefined && declarator.id.type === 'Identifier'
				? [
						{
							kind,
							name: declarator.id.name,
							node: declarator.id,
						},
					]
				: [];
		});
	}

	const kind = getKind(declaration);
	if (kind === undefined) {
		return [];
	}

	const id =
		'id' in declaration && declaration.id?.type === 'Identifier'
			? declaration.id
			: null;

	return [
		{
			kind,
			name: id?.name,
			node: id ?? declaration,
		},
	];
}

/**
 * Collects the local names that `export { name }` and `export default name` export.
 */
function getNamesExportedByReference(program: ESTree.Program): Set<string> {
	const names = new Set<string>();

	for (const statement of program.body) {
		if (
			statement.type === 'ExportDefaultDeclaration' &&
			statement.declaration.type === 'Identifier'
		) {
			names.add(statement.declaration.name);
		}

		if (statement.type !== 'ExportNamedDeclaration' || statement.source !== null) {
			continue;
		}

		for (const specifier of statement.specifiers) {
			if (specifier.local.type !== 'Identifier') {
				continue;
			}

			names.add(specifier.local.name);
		}
	}

	return names;
}

export const requireJsdoc = defineRule({
	create: (context) => {
		if (!isPublicFile(pathToFileURL(context.filename))) {
			return {};
		}

		function hasJsdoc(statement: ESTree.Node): boolean {
			const comment = context.sourceCode.getCommentsBefore(statement).at(-1);
			return comment?.type === 'Block' && comment.value.startsWith('*');
		}

		return {
			Program: (program): void => {
				const exportedByReference = getNamesExportedByReference(program);
				const overloaded = new Set<string>();

				for (const statement of program.body) {
					const isExport =
						statement.type === 'ExportDefaultDeclaration' ||
						statement.type === 'ExportNamedDeclaration';
					const declaration = isExport ? statement.declaration : statement;
					if (declaration === null) {
						continue;
					}

					for (const { kind, name, node } of getDocumentables(declaration)) {
						const isExported =
							isExport ||
							(name !== undefined && exportedByReference.has(name));
						// The overload signatures carry the docs, not the implementation.
						const isImplementation =
							name !== undefined && overloaded.has(name);
						if (
							declaration.type === 'TSDeclareFunction' &&
							name !== undefined
						) {
							overloaded.add(name);
						}

						if (!isExported || isImplementation || hasJsdoc(statement)) {
							continue;
						}

						context.report({
							data: { kind, name: name ?? 'default' },
							messageId: 'requireJsdoc',
							node,
						});
					}
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require a JSDoc comment on a function or class that a package exports, which is one in an entry point of its \`package.json\` or in a file that an entry point re-exports.`,
		},
		messages: {
			requireJsdoc: `Add a JSDoc comment to the exported {{kind}} \`{{name}}\`.`,
		},
		type: 'suggestion',
	},
});
