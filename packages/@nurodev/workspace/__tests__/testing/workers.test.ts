import { describe, it } from 'vite-plus/test';

import { dedent } from '#/testing/dedent.ts';
import { listMatrixWorkers, listScriptWorkers } from '#/testing/workers.ts';
import { createMemoryRepository } from '#/tests/testing/memory-repository.ts';

describe('listScriptWorkers', () => {
	it('lists each Worker with a script of the kind', async ({ expect }) => {
		const repository = createMemoryRepository({
			'package.json': JSON.stringify({
				scripts: {
					build: 'vp run workspace:build',
					'build:api': 'vp run api',
					'build:web': 'vp run web',
					'deploy:docs': 'vp run docs',
				},
			}),
		});

		const workers = await listScriptWorkers(repository, 'build');
		expect(workers).toEqual(['api', 'web']);
	});
});

describe('listMatrixWorkers', () => {
	it('lists each entry of the `worker` matrix', async ({ expect }) => {
		const repository = createMemoryRepository({
			'.github/workflows/ci.yml': dedent /* yaml */ `
				jobs:
				    deploy:
				        strategy:
				            matrix:
				                worker:
				                    - web
				                    - api
				        steps:
				            - run: pnpm build
			`,
		});

		const workers = await listMatrixWorkers(repository);
		expect(workers).toEqual(['api', 'web']);
	});

	it('lists nothing without the matrix', async ({ expect }) => {
		const repository = createMemoryRepository({
			'.github/workflows/ci.yml': 'jobs:',
		});

		const workers = await listMatrixWorkers(repository);
		expect(workers).toEqual([]);
	});
});
