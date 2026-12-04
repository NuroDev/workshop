import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	plugins: lazyPlugins(async () => {
		if (process.env.VITEST) {
			const migrations = await readD1Migrations(
				fileURLToPath(new URL('./migrations', import.meta.url).href),
			);

			return [
				cloudflareTest({
					config: true,
					main: './src/index.ts',
					miniflare: {
						bindings: {
							BETTER_AUTH_SECRET: 'test-secret-at-least-32-characters-long',
							BETTER_AUTH_URL: 'http://localhost',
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
					},
					remoteBindings: false,
					verbose: false,
				}),
			];
		}

		return [cloudflare()];
	}),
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
				command: 'tsc --noEmit -p tsconfig.json -p __tests__/tsconfig.json',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
					'task:cf-typegen',
				],
			},
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@workers/auth',
		setupFiles: ['__tests__/setup.ts'],
	},
});
