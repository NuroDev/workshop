import { describe, it } from 'vite-plus/test';

import { dedent } from '#/testing/dedent.ts';
import {
	listClientZodImports,
	listRangeless,
	listUnshipped,
} from '#/testing/manifests.ts';
import { createMemoryRepository } from '#/tests/testing/memory-repository.ts';

describe('listRangeless', () => {
	it('lists each workspace dependency that has no range', async ({ expect }) => {
		const repository = createMemoryRepository({
			'package.json': JSON.stringify({
				dependencies: {
					bare: 'workspace:',
					ranged: 'workspace:*',
					shared: 'catalog:utils',
				},
				peerDependencies: {
					peer: 'workspace:',
				},
			}),
		});

		const rangeless = await listRangeless(repository, 'package.json');
		expect(rangeless).toEqual(['bare', 'peer']);
	});
});

describe('listUnshipped', () => {
	it('follows conditional exports to the files they point at', async ({ expect }) => {
		const repository = createMemoryRepository({
			'package.json': JSON.stringify({
				files: ['dist'],
				publishConfig: {
					exports: {
						'.': {
							import: './dist/index.mjs',
							types: './dist/index.d.mts',
						},
						'./cli': {
							default: './bin/cli.mjs',
						},
					},
				},
			}),
		});

		const missing = await listUnshipped(repository, 'package.json');
		expect(missing).toEqual(['bin/cli.mjs']);
	});
});

describe('listClientZodImports', () => {
	it('lists nothing for a package without a client export', async ({ expect }) => {
		const repository = createMemoryRepository({
			'package.json': JSON.stringify({
				exports: {
					'.': './src/index.ts',
				},
			}),
		});

		const zodImports = await listClientZodImports(repository, 'package.json');
		expect(zodImports).toEqual([]);
	});

	it('follows the imports of the package to each zod module that the client loads', async ({
		expect,
	}) => {
		const repository = createMemoryRepository({
			'pkg/config.ts': dedent /* typescript */ `
				import 'zod/mini';
			`,
			'pkg/package.json': JSON.stringify({
				exports: {
					'./client': './src/client.ts',
				},
				imports: {
					'#/*': './src/*',
					'#/config.ts': './config.ts',
					'#/utils/*': './src/helpers/*',
				},
			}),
			'pkg/src/client.ts': dedent /* typescript */ `
				import type { Schema } from 'zod/v4';
				import { type Locale } from 'zod/locales';
				export type { Core } from 'zod/v4/core';
				import { format } from '#/format.ts';
				import { parse } from '#/utils/parse.ts';
			`,
			'pkg/src/format.ts': dedent /* typescript */ `
				import { parse } from '#/utils/parse.ts';
				export { config } from '#/config.ts';
				export const load = async () => import('zod/v3');
			`,
			'pkg/src/helpers/parse.ts': dedent /* typescript */ `
				import { z } from 'zod';
				import { format } from '#/format.ts';
			`,
		});

		const zodImports = await listClientZodImports(repository, 'pkg/package.json');
		expect(zodImports.toSorted()).toEqual(['zod', 'zod/mini', 'zod/v3']);
	});
});
