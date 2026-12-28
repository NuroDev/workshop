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

/**
 * Registers the tests of the root `package.json` and of each one in the workspaces: it
 * takes each version from a catalog or the workspace, gives each workspace dependency a
 * range, publishes the exports it declares with a `README.md`, and ships every file those
 * exports point at.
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
	});
}
