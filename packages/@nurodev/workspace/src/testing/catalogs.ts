import { describe, it } from 'vite-plus/test';

import { readEntries } from '#/testing/repository.ts';
import type { Repository } from '#/testing/repository.ts';

const CATALOG_ENTRY = /^ {8}'?(?<name>[^':\s]+)'?: '?(?<version>[^'\n]+)'?$/gmu;

function getBundledVersion(
	bundled: Map<string, string>,
	name: string,
): string | undefined {
	// A Vitest package that Vite+ does not bundle still has to match its Vitest.
	return (
		bundled.get(name) ??
		(name.startsWith('@vitest/') ? bundled.get('vitest') : undefined)
	);
}

/**
 * Lists each catalog entry, as `name: version`, whose version differs from the one that
 * Vite+ bundles.
 */
export async function listMismatchedCatalogEntries(
	repository: Repository,
): Promise<Array<string>> {
	const dependencies = await readEntries(
		repository,
		'node_modules/vite-plus/package.json',
		['dependencies'],
	);
	const bundled = new Map(
		dependencies.map(([name, version]) => [name, String(version).replace(/^=/u, '')]),
	);
	const workspace = await repository.read('pnpm-workspace.yaml');

	const mismatched = workspace
		.matchAll(CATALOG_ENTRY)
		.map((match) => ({
			name: String(match.groups?.name),
			version: String(match.groups?.version),
		}))
		.filter(({ name, version }) => {
			const expected = getBundledVersion(bundled, name);
			return expected !== undefined && version !== expected;
		})
		.map(({ name, version }) => `${name}: ${version}`);

	return [...mismatched];
}

/**
 * Registers the test that the `pnpm-workspace.yaml` catalogs give each tool that Vite+
 * bundles the version that Vite+ uses.
 */
export function describeCatalogs(repository: Repository): void {
	describe('the catalogs', () => {
		it('give each tool that Vite+ bundles the version that Vite+ uses', async ({
			expect,
		}) => {
			const mismatched = await listMismatchedCatalogEntries(repository);
			expect(mismatched).toEqual([]);
		});
	});
}
