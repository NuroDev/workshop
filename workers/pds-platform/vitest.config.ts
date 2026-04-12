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
						CLOUDFLARE_ACCOUNT_ID: 'test-account-id',
						CLOUDFLARE_API_TOKEN: 'your-test-token',
						PLATFORM_ENCRYPTION_KEY: 'test-encryption-key-32-chars-long',
						TEST_MIGRATIONS: migrations,
					},
					d1Databases: ['DB'],
					d1Migrations: {
						DB: {
							path: 'src/db/migrations',
						},
					},
					r2Buckets: ['R2_BUCKET'],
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
					'fake-entries/router.js',
				),
				'#tanstack-start-entry': path.resolve(
					TssClientCoreDistPath,
					'fake-entries/start.js',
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
