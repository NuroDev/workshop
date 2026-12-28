import { describe, it } from 'vite-plus/test';

import { listRangeless, listUnshipped } from '#/testing/manifests.ts';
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
