import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseSync } from 'vite-plus';

import { getImportedName } from '#/oxlint/utils/declaration.ts';
import { readManifest } from '#/oxlint/utils/manifest.ts';
import {
	findWorkspaceManifest,
	resolveSourceImport,
} from '#/oxlint/utils/module-graph.ts';
import type { Statement } from '#/oxlint/utils/module-graph.ts';

const CODE_BLOCK =
	/^[\t ]*```(?<language>javascript|typescript|[jt]sx?)(?:[\t ].*)?\n(?<code>(?:(?![\t ]*```).*\n)*)[\t ]*```/gmu;
const EXTENSIONS = new Map([
	['javascript', 'js'],
	['typescript', 'ts'],
]);
const SOURCE_FILE = /\.[jt]sx?$/u;

/**
 * Lists the names that a file exports, types included.
 *
 * @param file File URL to read
 * @param seen The files that led here, which ends a cycle of re-exports
 * @returns The names, or `undefined` when the file passes on everything from a file that
 *   cannot be read, such as one of an npm package
 */
function listExports(file: URL, seen = new Set<string>()): Set<string> | undefined {
	const names = new Set<string>();
	if (seen.has(file.href)) {
		return names;
	}

	seen.add(file.href);
	const { module } = parseSync(fileURLToPath(file), readFileSync(file, 'utf8'));
	for (const entry of module.staticExports.flatMap(({ entries }) => entries)) {
		const { exportName, moduleRequest } = entry;
		if (exportName.kind !== 'None') {
			names.add(exportName.name ?? 'default');
			continue;
		}

		const source = moduleRequest && resolveSourceImport(moduleRequest.value, file);
		const passedOn = source && listExports(source, seen);
		if (!passedOn) {
			return undefined;
		}

		for (const name of passedOn) {
			names.add(name);
		}
	}

	return names;
}

/**
 * Lists what one import takes from a workspace that the workspace does not export.
 */
function listMissingExports(statement: Statement, file: URL): Array<string> {
	if (statement.type !== 'ImportDeclaration') {
		return [];
	}

	const specifier = statement.source.value;
	const manifest = findWorkspaceManifest(specifier, file);
	if (manifest === undefined) {
		return [];
	}

	const { exports = {}, name: packageName = '' } = readManifest(manifest);
	const subpath = `.${specifier.slice(packageName.length)}`;
	const isPattern = Object.keys(exports).some((key) => key.includes('*'));
	if (!(subpath in exports) && !isPattern) {
		return [`'${specifier}' is not an export of the package`];
	}

	const source = resolveSourceImport(specifier, file);
	const exported =
		source && SOURCE_FILE.test(source.pathname) ? listExports(source) : undefined;
	if (exported === undefined) {
		return [];
	}

	return statement.specifiers
		.map((imported) => getImportedName(imported))
		.filter((name) => name !== undefined && !exported.has(name))
		.map((name) => `'${specifier}' does not export \`${name}\``);
}

/**
 * Finds the code examples in prose that cannot work. An example may be a whole file, or
 * properties of an object.
 *
 * @param text Markdown, or the text of a JSDoc comment without its leading asterisks
 * @param file File URL of the file that holds the text
 * @returns What is wrong with each example, empty when all of them can work
 */
export function listExampleProblems(text: string, file: URL): Array<string> {
	return Array.from(text.matchAll(CODE_BLOCK)).flatMap(({ groups }) => {
		const { code = '', language = 'ts' } = groups ?? {};
		const name = `example.${EXTENSIONS.get(language) ?? language}`;
		const { errors, program } = parseSync(name, code);
		const [error] = errors;
		if (error === undefined) {
			return program.body.flatMap((statement) =>
				listMissingExports(statement, file),
			);
		}

		const isObjectBody = parseSync(name, `({${code}})`).errors.length === 0;
		return isObjectBody ? [] : [`it does not parse: ${error.message}`];
	});
}
