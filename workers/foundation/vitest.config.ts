import path from 'node:path';

import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

// TODO: Vitest isn't automatically resolving these TSS imports
const TssClientCoreDistPath = path.join(
	__dirname,
	'node_modules/@tanstack/start-client-core/dist/esm',
);

export default defineConfig(async () => {
	const migrations = await readD1Migrations(
		path.join(__dirname, 'src', 'db', 'migrations'),
	);

	return {
		plugins: [
			cloudflareTest({
				miniflare: {
					bindings: {
						BETTER_AUTH_SECRET: 'test-secret-at-least-32-characters-long',
						BETTER_AUTH_URL: 'http://localhost:3000',
						TEST_MIGRATIONS: migrations,
					},
					compatibilityFlags: [
						'enable_nodejs_fs_module',
						'enable_nodejs_http_modules',
						'enable_nodejs_perf_hooks_module',
						'enable_nodejs_process_v2',
						'enable_nodejs_tty_module',
						'enable_nodejs_v8_module',
					],
					d1Databases: ['DB'],
					d1Migrations: {
						DB: {
							path: 'src/db/migrations',
						},
					},
					r2Buckets: ['BLOB_ASSETS'],
				},
				wrangler: {
					configPath: './wrangler.jsonc',
				},
			}),
		],
		resolve: {
			alias: {
				'#tanstack-router-entry': path.resolve(
					TssClientCoreDistPath,
					'fake-start-entry.js',
				),
				'#tanstack-start-entry': path.resolve(
					TssClientCoreDistPath,
					'fake-start-entry.js',
				),
				'#tanstack-start-plugin-adapters': path.resolve(
					TssClientCoreDistPath,
					'fake-entries/plugin-adapters.js',
				),
				'~': path.resolve(__dirname, 'src'),
			},
		},
		test: {
			globals: true,
			include: ['__tests__/**/*.test.ts'],
			setupFiles: ['__tests__/setup.ts'],
		},
	};
});
