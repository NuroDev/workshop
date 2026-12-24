import { describe, it } from 'vite-plus/test';

import { dedent } from '#/testing/dedent.ts';
import { readWorkerName } from '#/testing/workers.ts';
import { createMemoryRepository } from '#/tests/testing/memory-repository.ts';

describe('readWorkerName', () => {
	it.for([
		{
			config: dedent /* typescript */ `
				export default defineConfig({
					worker: {
						name: 'api',
					},
				});
			`,
			expected: 'api',
			name: 'a string',
		},
		{
			config: dedent /* typescript */ `
				const DOMAIN = 'example.com';
				const WORKER_NAME = 'api';

				export default defineConfig({
					worker: {
						name: WORKER_NAME,
					},
				});
			`,
			expected: 'api',
			name: 'a constant',
		},
		{
			config: dedent /* typescript */ `
				export default defineConfig({
					worker: {
						env: {
							BLOBS: bindings.r2({
								name: 'blobs',
							}),
						},
					},
				});
			`,
			expected: undefined,
			name: 'only the name of a binding',
		},
	])('reads $expected from $name', async ({ config, expected }, { expect }) => {
		const repository = createMemoryRepository({
			'workers/api/cloudflare.config.ts': config,
		});

		const name = await readWorkerName(repository, 'workers/api/');
		expect(name).toBe(expected);
	});
});
