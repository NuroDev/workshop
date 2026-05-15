import path from 'node:path';

import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
	const migrations = await readD1Migrations(
		path.join(__dirname, 'src', 'db', 'migrations'),
	);

	return {
		plugins: [
			cloudflareTest({
				miniflare: {
					bindings: {
						BOT_CONTACT_EMAIL: 'test@brandbear.local',
						PUBLIC_ORIGIN: 'http://localhost:8787',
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
					kvNamespaces: ['CACHE'],
					r2Buckets: ['ASSETS_BUCKET'],
				},
				wrangler: {
					configPath: './wrangler.jsonc',
				},
			}),
		],
		resolve: {
			alias: {
				'~': path.resolve(__dirname, 'src'),
			},
		},
		test: {
			include: ['__tests__/**/*.test.ts'],
			name: '@workers/brandbear',
			setupFiles: ['__tests__/setup.ts'],
		},
	};
});
