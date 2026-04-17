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
						// Empty CF_ACCESS_* values make the Access middleware a no-op in tests,
						// so handlers can be hit without a real JWT.
						CF_ACCESS_AUD: '',
						CF_ACCESS_TEAM_DOMAIN: '',
						DISCORD_WEBHOOK_URL: '',
						DRY_RUN: '1',
						ENCRYPTION_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
						TEST_MIGRATIONS: migrations,
					},
					d1Databases: ['DB'],
				},
				wrangler: {
					configPath: './wrangler.jsonc',
				},
			}),
		],
		resolve: {
			alias: {
				'@': path.resolve(__dirname, '__tests__'),
				'~': path.resolve(__dirname, 'src'),
			},
		},
		test: {
			include: ['__tests__/**/*.test.ts'],
			name: 'assistant-buyer',
			setupFiles: ['__tests__/setup.ts'],
		},
	};
});
