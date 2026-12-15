import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseSync } from 'vite-plus';

import { findManifest, readManifest } from '#/oxlint/utils/manifest.ts';
import { findRepositoryRoot, listWorkspaces } from '#/oxlint/utils/workspace.ts';

const SOURCE_FILE = /\.[cm]?[jt]sx?$/u;

export type Statement = ReturnType<typeof parseSync>['program']['body'][number];

/**
 * The parts of a statement that say what it imports. The statements that a rule visits
 * and the ones that `readStatements` returns have different types, and both fit this
 * one.
 */
interface ImportingStatement {
	exportKind?: string | null;
	importKind?: string | null;
	source?: { value: string } | null;
	type: string;
}

interface RuntimeImport<T extends ImportingStatement> {
	specifier: string;
	statement: T;
}

/**
 * Resolves a specifier such as `#/utils/log.ts` through the `imports` field of the
 * package that owns the importer.
 */
function resolveAlias(specifier: string, importer: URL): URL | undefined {
	const manifest = findManifest(new URL('.', importer));
	if (manifest === undefined) {
		return undefined;
	}

	const { imports = {} } = readManifest(manifest);
	const [match] = Object.entries(imports)
		.flatMap(([pattern, target]) =>
			typeof target === 'string'
				? [{ prefix: pattern.replace(/\*$/u, ''), target }]
				: [],
		)
		.filter(({ prefix }) => specifier.startsWith(prefix))
		.toSorted((a, b) => b.prefix.length - a.prefix.length);

	return (
		match &&
		new URL(match.target.replace('*', specifier.slice(match.prefix.length)), manifest)
	);
}

/**
 * Finds the manifest of the workspace that a specifier such as
 * `@nurodev/workers-utils/queues` names.
 *
 * @param specifier The text of the import
 * @param importer File URL of the file that holds the import
 * @returns File URL of the `package.json`, or `undefined` for an npm package
 */
export function findWorkspaceManifest(specifier: string, importer: URL): URL | undefined {
	const root = findRepositoryRoot(new URL('.', importer));
	if (root === undefined) {
		return undefined;
	}

	return listWorkspaces(root)
		.map((workspace) => new URL(`${workspace}/package.json`, root))
		.find((manifest) => {
			const { name } = readManifest(manifest);
			return (
				name !== undefined &&
				(specifier === name || specifier.startsWith(`${name}/`))
			);
		});
}

/**
 * Resolves a specifier such as `@nurodev/workers-utils/queues` through the `exports`
 * field of the workspace that it names.
 */
function resolveWorkspacePackage(specifier: string, importer: URL): URL | undefined {
	const manifest = findWorkspaceManifest(specifier, importer);
	if (manifest === undefined) {
		return undefined;
	}

	const { exports = {}, name = '' } = readManifest(manifest);
	const target = exports[`.${specifier.slice(name.length)}`];
	return typeof target === 'string' ? new URL(target, manifest) : undefined;
}

/**
 * Resolves an import of a file in this repository, which is relative, through an alias,
 * or from another workspace.
 *
 * @param specifier The text of the import
 * @param importer File URL of the file that holds the import
 * @returns The file, or `undefined` for an npm package or a file that does not exist
 */
export function resolveSourceImport(specifier: string, importer: URL): URL | undefined {
	function resolveFile(): URL | undefined {
		if (specifier.startsWith('.')) {
			return new URL(specifier, importer);
		}

		return specifier.startsWith('#')
			? resolveAlias(specifier, importer)
			: resolveWorkspacePackage(specifier, importer);
	}

	const file = resolveFile();
	return file && existsSync(file) ? file : undefined;
}

/**
 * Parses the text of a file with Oxc.
 *
 * @param file File URL the text belongs to, which is not read
 * @param text The text to parse
 * @returns The top-level statements of the file
 */
export function parseStatements(file: URL, text: string): Array<Statement> {
	return parseSync(fileURLToPath(file), text).program.body;
}

/**
 * Reads a file and parses it with Oxc.
 *
 * @param file File URL to read
 * @returns The top-level statements of the file
 */
export function readStatements(file: URL): Array<Statement> {
	return parseStatements(file, readFileSync(file, 'utf8'));
}

/**
 * Lists the static imports and re-exports that still exist at runtime, so not the ones of
 * a type.
 *
 * @param statements Top-level statements of a file
 * @returns Each specifier, with the statement that imports it
 */
export function listRuntimeImports<T extends ImportingStatement>(
	statements: Array<T>,
): Array<RuntimeImport<T>> {
	return statements.flatMap((statement) =>
		statement.source &&
		statement.importKind !== 'type' &&
		statement.exportKind !== 'type'
			? [{ specifier: statement.source.value, statement }]
			: [],
	);
}

/**
 * Follows an import through the files of the repository until it reaches a specifier that
 * matches.
 *
 * @param specifier The import to start from
 * @param importer File URL of the file that holds the import
 * @param isMatch Tells whether a specifier is the one to find
 * @returns The specifiers on the shortest path to the match, or `undefined` when no path
 *   reaches one
 */
export function findImportPath(
	specifier: string,
	importer: URL,
	isMatch: (specifier: string) => boolean,
): Array<string> | undefined {
	const queue = [{ importer, path: [specifier], specifier }];
	const seen = new Set<string>();

	for (const current of queue) {
		if (isMatch(current.specifier)) {
			return current.path;
		}

		const file = resolveSourceImport(current.specifier, current.importer);
		if (file === undefined || seen.has(file.href)) {
			continue;
		}

		seen.add(file.href);
		for (const next of listRuntimeImports(readStatements(file))) {
			queue.push({
				importer: file,
				path: current.path.concat(next.specifier),
				specifier: next.specifier,
			});
		}
	}

	return undefined;
}

/**
 * Tells whether a package exports the contents of a file, as an entry point in the
 * `exports` of its `package.json` or through `export ... from` in one.
 *
 * @param file File URL of the file to check
 * @returns Whether another package can import from the file
 */
export function isPublicFile(file: URL): boolean {
	const manifest = findManifest(new URL('.', file));
	if (manifest === undefined) {
		return false;
	}

	const queue = Object.values(readManifest(manifest).exports ?? {})
		.filter((target) => typeof target === 'string')
		.filter((target) => SOURCE_FILE.test(target))
		.map((target) => new URL(target, manifest))
		.filter((entry) => existsSync(entry));
	const seen = new Set<string>();

	for (const current of queue) {
		if (current.href === file.href) {
			return true;
		}
		if (seen.has(current.href)) {
			continue;
		}

		seen.add(current.href);
		const reExports = readStatements(current).filter(
			({ type }) => type !== 'ImportDeclaration',
		);
		for (const { specifier } of listRuntimeImports(reExports)) {
			const source = resolveSourceImport(specifier, current);
			if (source) queue.push(source);
		}
	}

	return false;
}
