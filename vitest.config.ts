import path from 'node:path';
import {
	defineWorkersProject,
	readD1Migrations,
} from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersProject(async () => {
	const [migrations, seedData] = await Promise.all([
		readD1Migrations(path.join(__dirname, 'src', 'db', 'migrations')),
		readD1Migrations(path.join(__dirname, 'tests', 'fixtures', 'seed')),
	]);

	return {
		resolve: {
			alias: {
				'~': path.resolve(__dirname, 'src'),
				'@': path.resolve(__dirname, 'tests'),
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
							TEST_SEED_DATA: seedData,
						},
					},
					wrangler: {
						configPath: './wrangler.jsonc',
						// environment: 'testing',
					},
				},
			},
		},
	};
});
