import { readStatements, resolveSourceImport } from '#/oxlint/utils/module-graph.ts';
import type { Statement } from '#/oxlint/utils/module-graph.ts';

const LOCAL_SPECIFIER = /^[.#~]/u;

type DefaultExport = Extract<
	Statement,
	{ type: 'ExportDefaultDeclaration' }
>['declaration'];
type Variable = Extract<
	Statement,
	{ type: 'VariableDeclaration' }
>['declarations'][number];

type ModuleName =
	| { name: string; type: 'Identifier' }
	| { type: 'Literal'; value: string };

/**
 * The parts of an import specifier that say what it imports, whichever parser read it.
 */
interface ImportSpecifier {
	imported?: ModuleName;
	type: string;
}

/**
 * A file and its top-level statements.
 */
export interface Module {
	file: URL;
	statements: Array<Statement>;
}

/**
 * A name that one file imports from another.
 */
export interface ImportReference {
	importer: URL;
	/**
	 * The name the other file exports, or `undefined` for a namespace.
	 */
	name: string | undefined;
	specifier: string;
}

/**
 * What a name stands for. A declaration of an npm package is not looked up.
 */
type Declaration =
	| { file: URL; kind: 'local'; node: DefaultExport | NonNullable<Variable['init']> }
	| { kind: 'package' };

function getModuleName(name: ModuleName): string {
	return name.type === 'Literal' ? name.value : name.name;
}

/**
 * Reads the name that an import specifier takes from the other file.
 *
 * @param specifier One specifier of an import declaration
 * @returns The exported name, or `undefined` for a namespace
 */
export function getImportedName(specifier: ImportSpecifier): string | undefined {
	if (specifier.type === 'ImportNamespaceSpecifier') {
		return undefined;
	}

	return specifier.imported ? getModuleName(specifier.imported) : 'default';
}

/**
 * Finds what a name at the top level of a file stands for.
 *
 * @param name The name to look up
 * @param module The file to look in
 * @param seen The lookups that led here, which ends a cycle of re-exports
 * @returns The declaration, or `undefined` for a global and for an import that leads
 *   nowhere
 */
export function findBinding(
	name: string,
	module: Module,
	seen = new Set<string>(),
): Declaration | undefined {
	const { file, statements } = module;
	for (const statement of statements) {
		if (statement.type === 'ImportDeclaration') {
			const specifier = statement.specifiers.find(
				({ local }) => local.name === name,
			);
			if (specifier === undefined) {
				continue;
			}

			return findDeclaration(
				{
					importer: file,
					name: getImportedName(specifier),
					specifier: statement.source.value,
				},
				seen,
			);
		}

		const isExport =
			statement.type === 'ExportNamedDeclaration' ||
			statement.type === 'ExportDefaultDeclaration';
		const node = isExport ? statement.declaration : statement;
		const isNamed =
			node?.type === 'FunctionDeclaration' || node?.type === 'ClassDeclaration';
		if (isNamed && node.id?.name === name) {
			return { file, kind: 'local', node };
		}
		if (node?.type !== 'VariableDeclaration') {
			continue;
		}

		const variable = node.declarations.find(
			({ id }) => id.type === 'Identifier' && id.name === name,
		);
		if (variable?.init) {
			return { file, kind: 'local', node: variable.init };
		}
	}

	return undefined;
}

/**
 * Finds what an export of a file stands for.
 */
function findExport(
	name: string,
	module: Module,
	seen: Set<string>,
): Declaration | undefined {
	const { file, statements } = module;
	for (const statement of statements) {
		if (statement.type === 'ExportDefaultDeclaration' && name === 'default') {
			const { declaration } = statement;
			if (declaration.type === 'Identifier') {
				return findBinding(declaration.name, module, seen);
			}

			return { file, kind: 'local', node: declaration };
		}
		if (statement.type !== 'ExportNamedDeclaration') {
			continue;
		}

		const specifier = statement.specifiers.find(
			({ exported }) => getModuleName(exported) === name,
		);
		if (specifier === undefined) {
			continue;
		}

		const local = getModuleName(specifier.local);
		return statement.source
			? findDeclaration(
					{ importer: file, name: local, specifier: statement.source.value },
					seen,
				)
			: findBinding(local, module, seen);
	}

	const binding = findBinding(name, module, seen);
	if (binding) {
		return binding;
	}

	const candidates = statements
		.filter((statement) => statement.type === 'ExportAllDeclaration')
		.filter(({ exported }) => exported === null)
		.map(({ source }) =>
			findDeclaration({ importer: file, name, specifier: source.value }, seen),
		);
	return (
		candidates.find((candidate) => candidate?.kind === 'local') ??
		candidates.find((candidate) => candidate !== undefined)
	);
}

/**
 * Follows an import, through any re-exports, to the declaration it stands for.
 *
 * @param reference The name, and the import that brings it in
 * @param seen The lookups that led here, which ends a cycle of re-exports
 * @returns The declaration, or `undefined` for a namespace and for a file or a name that
 *   does not exist, which the type checker reports
 */
export function findDeclaration(
	reference: ImportReference,
	seen = new Set<string>(),
): Declaration | undefined {
	const { importer, name, specifier } = reference;
	const file = resolveSourceImport(specifier, importer);
	if (file === undefined && !LOCAL_SPECIFIER.test(specifier)) {
		return { kind: 'package' };
	}

	const key = `${file?.href} ${name}`;
	if (file === undefined || name === undefined || seen.has(key)) {
		return undefined;
	}

	seen.add(key);
	return findExport(name, { file, statements: readStatements(file) }, seen);
}
