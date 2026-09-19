import { fileURLToPath } from 'node:url';

import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import zodCompiler from 'zod-compiler/vite';

// TODO: Vitest isn't automatically resolving these TSS imports
const tssClientCoreDistUrl = new URL(
	'./node_modules/@tanstack/start-client-core/dist/esm/',
	import.meta.url,
);

export default defineConfig(async () => {
	const migrations = await readD1Migrations(
		fileURLToPath(new URL('./src/db/migrations', import.meta.url)),
	);

	return {
		logLevel: 'error' as const,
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
				verbose: false,
				wrangler: {
					configPath: './wrangler.jsonc',
				},
			}),
			zodCompiler(),
		],
		resolve: {
			alias: {
				'#tanstack-router-entry': fileURLToPath(
					new URL('fake-start-entry.js', tssClientCoreDistUrl),
				),
				'#tanstack-start-entry': fileURLToPath(
					new URL('fake-start-entry.js', tssClientCoreDistUrl),
				),
				'#tanstack-start-plugin-adapters': fileURLToPath(
					new URL('fake-entries/plugin-adapters.js', tssClientCoreDistUrl),
				),
				'~': fileURLToPath(new URL('./src', import.meta.url)),
			},
		},
		test: {
			globals: true,
			include: ['__tests__/**/*.test.ts'],
			setupFiles: ['__tests__/setup.ts'],
		},
	};
});
