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
						API_TOKEN: 'test-token',
						DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/test/test',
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
				},
				wrangler: {
					configPath: './wrangler.jsonc',
				},
			}),
		],
		resolve: {
			alias: {
				'@': path.resolve(__dirname, 'tests'),
				'~': path.resolve(__dirname, 'src'),
			},
		},
		test: {
			include: ['__tests__/**/*.test.ts'],
			name: 'api',
			setupFiles: ['__tests__/setup.ts'],
		},
	};
});
