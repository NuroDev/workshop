import { parseSync } from 'vite-plus';
import { describe, it } from 'vite-plus/test';

import { listEntries, readEntries } from '#/testing/repository.ts';
import type { Entries, Repository } from '#/testing/repository.ts';

const DEPENDENCY_FIELDS = [
	'dependencies',
	'devDependencies',
	'optionalDependencies',
	'peerDependencies',
];
const SHARED_VERSION = /^(?:catalog|workspace):/u;
const QUOTES = /['"`]/gu;
const ZOD = /^zod(?:\/|$)/u;

function listNames(entries: Entries): Array<string> {
	return entries.map(([name]) => name);
}

function listTargets(value: unknown): Array<string> {
	if (typeof value === 'string') return [value];
	return listEntries(value).flatMap(([, nested]) => listTargets(nested));
}

function isShipped(target: string, shipped: Array<string>): boolean {
	return shipped.some((file) => target === file || target.startsWith(`${file}/`));
}

function isPublished(manifest: Entries): boolean {
	return manifest.some(([name, value]) => name === 'private' && value === false);
}

function isPinned([, version]: [string, unknown]): boolean {
	return typeof version !== 'string' || !SHARED_VERSION.test(version);
}

async function listDependencies(repository: Repository, path: string): Promise<Entries> {
	const dependencies = await Promise.all(
		DEPENDENCY_FIELDS.map(async (field) => readEntries(repository, path, [field])),
	);

	return dependencies.flat();
}

/**
 * Lists the dependencies of a `package.json` that take a version from neither a catalog
 * nor the workspace.
 */
export async function listPinned(
	repository: Repository,
	path: string,
): Promise<Array<string>> {
	const dependencies = await listDependencies(repository, path);
	return listNames(dependencies.filter(isPinned));
}

/**
 * Lists the dependencies of a `package.json` that use `workspace:` without a range.
 * Changesets does not release a package when such a dependency gets a new version.
 */
export async function listRangeless(
	repository: Repository,
	path: string,
): Promise<Array<string>> {
	const dependencies = await listDependencies(repository, path);
	return listNames(dependencies.filter(([, version]) => version === 'workspace:'));
}

/**
 * Lists the files that the published exports of a `package.json` point at, but that its
 * `files` does not ship.
 */
export async function listUnshipped(
	repository: Repository,
	path: string,
): Promise<Array<string>> {
	const files = await readEntries(repository, path, ['files']);
	const exported = await readEntries(repository, path, ['publishConfig', 'exports']);

	const shipped = ['package.json', ...files.map(([, file]) => String(file))];
	return exported
		.flatMap(([, value]) => listTargets(value))
		.map((target) => target.replace(/^\.\//u, ''))
		.filter((target) => !isShipped(target, shipped));
}

function resolveImport(imports: Entries, specifier: string): string | undefined {
	const exact = imports.find(([key]) => key === specifier)?.[1];
	if (typeof exact === 'string') return exact;

	const [pattern, target] =
		imports
			.filter(([key]) => {
				const [prefix = '', suffix = ''] = key.split('*');
				return (
					key.includes('*') &&
					specifier.startsWith(prefix) &&
					specifier.endsWith(suffix)
				);
			})
			.toSorted(([a], [b]) => b.indexOf('*') - a.indexOf('*'))
			.at(0) ?? [];
	const [prefix = '', suffix = ''] = pattern?.split('*') ?? [];
	const match = specifier.slice(prefix.length, specifier.length - suffix.length);
	return typeof target === 'string' ? target.replace('*', match) : undefined;
}

function listValueImports(file: string, source: string): Array<string> {
	const { dynamicImports, staticExports, staticImports } = parseSync(
		file,
		source,
	).module;

	return [
		...staticImports
			.filter(
				({ entries }) =>
					entries.length === 0 || entries.some(({ isType }) => !isType),
			)
			.map(({ moduleRequest }) => moduleRequest.value),
		...staticExports
			.flatMap(({ entries }) => entries)
			.flatMap(({ isType, moduleRequest }) =>
				isType || moduleRequest === null ? [] : [moduleRequest.value],
			),
		...dynamicImports.map(({ moduleRequest }) =>
			source.slice(moduleRequest.start, moduleRequest.end).replaceAll(QUOTES, ''),
		),
	];
}

async function listLoaded(
	repository: Repository,
	entry: string,
	resolve: (specifier: string) => string | undefined,
): Promise<Set<string>> {
	const seen = new Set<string>();

	async function collect(file: string): Promise<void> {
		if (seen.has(file)) return;
		seen.add(file);

		const source = await repository.read(file);
		await Promise.all(
			listValueImports(file, source).map(async (specifier) => {
				const resolved = resolve(specifier);
				if (resolved === undefined) {
					seen.add(specifier);
					return;
				}

				await collect(resolved);
			}),
		);
	}

	await collect(entry);
	return seen;
}

/**
 * Lists the zod modules that the `./client` export of a `package.json` loads, following
 * its `imports`.
 */
export async function listClientZodImports(
	repository: Repository,
	path: string,
): Promise<Array<string>> {
	const exported = await readEntries(repository, path, ['exports']);

	const client = exported.find(([name]) => name === './client')?.[1];
	if (typeof client !== 'string') return [];

	const folder = path.replace(/package\.json$/u, '');
	const imports = await readEntries(repository, path, ['imports']);
	const loaded = await listLoaded(
		repository,
		`${folder}${client.replace(/^\.\//u, '')}`,
		(specifier) => {
			const target = resolveImport(imports, specifier);
			return target === undefined
				? undefined
				: `${folder}${target.replace(/^\.\//u, '')}`;
		},
	);

	return [...loaded].filter((module) => ZOD.test(module));
}

/**
 * Registers the tests of the root `package.json` and of each one in the workspaces: it
 * takes each version from a catalog or the workspace, gives each workspace dependency a
 * range, publishes the exports it declares with a `README.md`, ships every file those
 * exports point at, and keeps zod out of its `./client` export.
 *
 * @param workspaces A glob of the workspace folders
 */
export async function describeManifests(
	repository: Repository,
	workspaces: string,
): Promise<void> {
	const paths = await repository.find(`${workspaces}/package.json`);
	const manifests = ['package.json', ...paths].map((path) => ({
		path,
	}));

	describe('every package.json', () => {
		it.for(manifests)(
			'$path takes each version from a catalog or the workspace',
			async ({ path }, { expect }) => {
				const pinned = await listPinned(repository, path);
				expect(pinned).toEqual([]);
			},
		);

		it.for(manifests)(
			'$path gives each workspace dependency a range, such as `workspace:*`',
			async ({ path }, { expect }) => {
				const rangeless = await listRangeless(repository, path);
				expect(rangeless).toEqual([]);
			},
		);

		it.for(manifests)(
			'$path publishes the same exports that it declares',
			async ({ path }, { expect }) => {
				if (!isPublished(await readEntries(repository, path))) return;

				const declared = await readEntries(repository, path, ['exports']);
				const published = await readEntries(repository, path, [
					'publishConfig',
					'exports',
				]);

				expect(listNames(published)).toEqual(listNames(declared));
			},
		);

		it.for(manifests)(
			'$path has a `README.md` when it is published',
			async ({ path }, { expect }) => {
				if (!isPublished(await readEntries(repository, path))) return;

				const readme = path.replace(/package\.json$/u, 'README.md');
				const readmes = await repository.find(readme);
				expect(readmes).toEqual([readme]);
			},
		);

		it.for(manifests)(
			'$path ships every file that its published exports point at',
			async ({ path }, { expect }) => {
				const missing = await listUnshipped(repository, path);
				expect(missing).toEqual([]);
			},
		);

		it.for(manifests)(
			'$path keeps zod out of the client that it exports',
			async ({ path }, { expect }) => {
				const zodImports = await listClientZodImports(repository, path);
				expect(zodImports).toEqual([]);
			},
		);
	});
}
