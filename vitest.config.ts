import path from 'node:path';
import {
	defineWorkersProject,
	readD1Migrations,
} from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersProject(async () => {
	const migrationsPath = path.join(__dirname, 'src', 'db', 'migrations');
	const migrations = await readD1Migrations(migrationsPath);

	return {
		resolve: {
			alias: {
				'~': path.resolve(__dirname, 'src'),
			},
		},
		test: {
			setupFiles: ['./tests/setup.ts'],
			poolOptions: {
				workers: {
					singleWorker: true,
					miniflare: {
						bindings: {
							TEST_MIGRATIONS: migrations,
						},
					},
					wrangler: {
						configPath: './wrangler.jsonc',
					},
				},
			},
		},
	};
});
