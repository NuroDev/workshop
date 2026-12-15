import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseSync } from 'vite-plus';

import { findManifest, readManifest } from '#/oxlint/utils/manifest.ts';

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
 * Resolves an import of a file in the same package, relative or through an alias.
 *
 * @param specifier The text of the import
 * @param importer File URL of the file that holds the import
 * @returns The file, or `undefined` for a package or a file that does not exist
 */
export function resolveLocalImport(specifier: string, importer: URL): URL | undefined {
	const relative = specifier.startsWith('.') ? new URL(specifier, importer) : undefined;
	const file = specifier.startsWith('#') ? resolveAlias(specifier, importer) : relative;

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
 * Follows an import through the files of the package until it reaches a specifier that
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

		const file = resolveLocalImport(current.specifier, current.importer);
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
