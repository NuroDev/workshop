import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import { defineConfig, lazyPlugins } from 'vite-plus';
import zodCompiler from 'zod-compiler/vite';

// TODO: Vitest isn't automatically resolving these TSS imports
const tssClientCoreDistUrl = new URL(
	'./node_modules/@tanstack/start-client-core/dist/esm/',
	import.meta.url,
);

export default defineConfig({
	logLevel: process.env.VITEST ? 'error' : undefined,
	plugins: lazyPlugins(async () => {
		if (process.env.VITEST) {
			const migrations = await readD1Migrations(
				fileURLToPath(new URL('./src/db/migrations', import.meta.url)),
			);

			return [
				cloudflareTest({
					experimental: {
						newConfig: true,
					},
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
				}),
				zodCompiler(),
			];
		}

		return [
			cloudflare({
				viteEnvironment: {
					name: 'ssr',
				},
			}),
			tanstackStart(),
			react(),
			svgr(),
			tailwindcss(),
			zodCompiler(),
		];
	}),
	resolve: {
		alias: {
			...(process.env.VITEST
				? {
						'#tanstack-router-entry': fileURLToPath(
							new URL('fake-start-entry.js', tssClientCoreDistUrl),
						),
						'#tanstack-start-entry': fileURLToPath(
							new URL('fake-start-entry.js', tssClientCoreDistUrl),
						),
						'#tanstack-start-plugin-adapters': fileURLToPath(
							new URL(
								'fake-entries/plugin-adapters.js',
								tssClientCoreDistUrl,
							),
						),
					}
				: {}),
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	run: {
		tasks: {
			'task:build': {
				cache: {
					env: ['CLOUDFLARE_PREVIEW_BUILD'],
					input: [
						{
							auto: true,
						},
						'!.cloudflare/**',
						'!src/routeTree.gen.ts',
					],
				},
				command: 'vp build',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:cf-typegen': {
				cache: false,
				command: 'cf workers types',
			},
			'task:deploy': {
				cache: false,
				command: 'cf deploy',
				dependsOn: ['task:build', 'task:typecheck'],
			},
			'task:deploy:preview': {
				cache: false,
				command: 'cf previews deploy',
				dependsOn: ['task:build', 'task:typecheck'],
			},
			'task:dev': {
				cache: false,
				command: 'vp dev',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:preview': {
				cache: false,
				command: 'vp preview',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:test': {
				cache: false,
				command: 'vp test run',
			},
			'task:test:watch': {
				cache: false,
				command: 'vp test',
			},
			'task:typecheck': {
				command: 'tsc --noEmit',
				dependsOn: ['task:build', 'task:cf-typegen'],
			},
		},
	},
	server: {
		port: 3000,
	},
	test: {
		globals: true,
		include: ['__tests__/**/*.test.ts'],
		setupFiles: ['__tests__/setup.ts'],
	},
});
