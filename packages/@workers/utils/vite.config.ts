import { fileURLToPath } from 'node:url';

import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	pack: {
		clean: true,
		deps: {
			neverBundle: ['cloudflare:workers'],
		},
		dts: true,
		entry: {
			index: 'src/index.ts',
		},
		exports: true,
		format: 'esm',
	},
	plugins: [
		cloudflareTest({
			main: fileURLToPath(new URL('./__tests__/test-worker.ts', import.meta.url)),
			miniflare: {
				compatibilityDate: '2026-10-01',
				compatibilityFlags: [
					'enable_nodejs_fs_module',
					'enable_nodejs_http_modules',
					'enable_nodejs_perf_hooks_module',
					'enable_nodejs_process_v2',
					'enable_nodejs_tty_module',
					'enable_nodejs_v8_module',
					'nodejs_compat',
				],
			},
			verbose: false,
		}),
	],
	resolve: {
		alias: {
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	run: {
		tasks: {
			'task:build': {
				command: 'vp pack',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:dev': {
				cache: false,
				command: 'vp pack --watch --no-clean',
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
			'task:test:coverage': {
				cache: false,
				command: 'vp test run --coverage',
			},
			'task:typecheck': {
				command: 'tsc --noEmit',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
		},
	},
	test: {
		coverage: {
			include: ['src/**/*.ts'],
			provider: 'v8',
		},
		include: ['__tests__/**/*.test.ts'],
		name: '@workers/utils',
	},
});
