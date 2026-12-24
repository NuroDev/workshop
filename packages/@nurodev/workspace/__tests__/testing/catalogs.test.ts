import { describe, it } from 'vite-plus/test';

import { listMismatchedCatalogEntries } from '#/testing/catalogs.ts';
import { dedent } from '#/tests/oxlint/rule-tester.ts';
import { createMemoryRepository } from '#/tests/testing/memory-repository.ts';

const VITE_PLUS = {
	dependencies: {
		tsrs: '=1.2.0',
		vitest: '=5.1.2',
	},
};

describe('listMismatchedCatalogEntries', () => {
	it('lists each tool whose version differs from the one that Vite+ bundles', async ({
		expect,
	}) => {
		const repository = createMemoryRepository({
			'node_modules/vite-plus/package.json': JSON.stringify(VITE_PLUS),
			'pnpm-workspace.yaml': dedent /* yaml */ `
				catalogs:
				    tools:
				        tsrs: 1.1.0
				        vitest: '5.1.2'
				        zod: 4.0.0
			`,
		});

		const mismatched = await listMismatchedCatalogEntries(repository);
		expect(mismatched).toEqual(['tsrs: 1.1.0']);
	});

	it('holds a Vitest package that Vite+ does not bundle to the version of its Vitest', async ({
		expect,
	}) => {
		const repository = createMemoryRepository({
			'node_modules/vite-plus/package.json': JSON.stringify(VITE_PLUS),
			'pnpm-workspace.yaml': dedent /* yaml */ `
				catalogs:
				    tools:
				        '@vitest/coverage-v8': 5.1.2
				        '@vitest/ui': 5.0.0
			`,
		});

		const mismatched = await listMismatchedCatalogEntries(repository);
		expect(mismatched).toEqual(['@vitest/ui: 5.0.0']);
	});
});
