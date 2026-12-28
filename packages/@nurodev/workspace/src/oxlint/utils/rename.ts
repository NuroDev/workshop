import type { Context, ESTree, FixFn, Variable } from 'vite-plus/lint/plugins';

// A template, such as the one of an Astro file, can use a name that the linter cannot see.
// A declaration file exports its names without an `export`.
const PLAIN_SCRIPT_FILE = /(?<!\.d)\.[cm]?[jt]sx?$/u;

function isExported(id: ESTree.BindingIdentifier): boolean {
	const statement =
		id.parent.type === 'VariableDeclarator' ? id.parent.parent : id.parent;
	return statement.parent?.type.startsWith('Export') === true;
}

function isVisibleToOtherFiles({ references, scope }: Variable): boolean {
	return (
		scope.type === 'global' ||
		scope.block.type === 'TSModuleDeclaration' ||
		references.some(({ identifier }) => identifier.parent.type === 'ExportSpecifier')
	);
}

function isShorthand({ parent, range }: ESTree.Node): boolean {
	const property = parent?.type === 'AssignmentPattern' ? parent.parent : parent;
	return (
		property?.type === 'Property' &&
		property.shorthand &&
		property.key.range[0] === range[0]
	);
}

/**
 * Creates a fix that renames a variable or a type, with each reference to it in the file.
 *
 * @param context Context of the rule that reports the name
 * @param id Name in the declaration
 * @param name Name to give it, or `null` when no safe name exists
 * @returns A fix, which changes nothing when another file or a template may use the old
 *   name, or when the file already uses the new one
 */
export function renameDeclaration(
	{ filename, sourceCode }: Context,
	id: ESTree.BindingIdentifier,
	name: string | null,
): FixFn {
	return (fixer) => {
		if (name === null || !PLAIN_SCRIPT_FILE.test(filename)) return null;
		if (isExported(id)) return null;

		const [variable] = sourceCode.getDeclaredVariables(id.parent);
		// A schema and its type can share a name. They are one variable with two definitions.
		if (variable?.defs.length !== 1 || isVisibleToOtherFiles(variable)) return null;

		if (name in globalThis) return null;
		if (sourceCode.ast.tokens.some(({ value }) => value === name)) return null;

		// An initializer counts as a reference, at the position of the declaration.
		const replacements = new Map([[id.range[0], name]]);
		for (const { identifier } of variable.references) {
			replacements.set(
				identifier.range[0],
				isShorthand(identifier) ? `${id.name}: ${name}` : name,
			);
		}

		// The range of a name includes its type annotation.
		return [...replacements].map(([start, text]) =>
			fixer.replaceTextRange([start, start + id.name.length], text),
		);
	};
}
