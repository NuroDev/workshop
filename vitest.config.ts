import path from 'node:path';

import {
	defineWorkersConfig,
	readD1Migrations,
} from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersConfig(async () => {
	const migrations = await readD1Migrations(
		path.join(__dirname, 'src', 'db', 'migrations'),
	);

	return {
		resolve: {
			alias: {
				'@': path.resolve(__dirname, 'tests'),
				'~': path.resolve(__dirname, 'src'),
			},
		},
		test: {
			include: ['__tests__/**/*.test.ts'],
			name: 'api',
			poolOptions: {
				workers: {
					singleWorker: true,
					miniflare: {
						bindings: {
							API_TOKEN: 'test-token',
							TEST_MIGRATIONS: migrations,
						},
						d1Databases: ['DB'],
					},
					wrangler: {
						configPath: './wrangler.jsonc',
					},
				},
			},
			setupFiles: ['__tests__/setup.ts'],
		},
	};
});
