import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { coverage, task } from '@nurodev/workspace/vite-plus';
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
			queues: 'src/queues.ts',
			scheduled: 'src/scheduled.ts',
		},
		exports: {
			devExports: true,
			enabled: true,
			packageJson: true,
		},
		format: 'esm',
	},
	plugins: [
		cloudflareTest({
			miniflare: {
				compatibilityDate: '2026-10-01',
				compatibilityFlags: [
					// 'enable_nodejs_fs_module',
					// 'enable_nodejs_http_modules',
					// 'enable_nodejs_perf_hooks_module',
					// 'enable_nodejs_process_v2',
					// 'enable_nodejs_tty_module',
					// 'enable_nodejs_v8_module',
					// 'nodejs_compat',
				],
				queueProducers: {
					MY_QUEUE: 'my-queue',
				},
			},
		}),
	],
	run: {
		tasks: {
			'task:build': task.pack(),
			'task:dev': task.pack({
				watch: true,
			}),
			'task:test': task.test(),
			'task:test:coverage': task.test({
				coverage: true,
			}),
			'task:test:watch': task.test({
				watch: true,
			}),
			'task:typecheck': task.typecheck({
				projects: ['tsconfig.json', '__tests__/tsconfig.json'],
			}),
		},
	},
	test: {
		coverage,
		include: ['__tests__/**/*.test.ts'],
		name: '@nurodev/workers-utils',
	},
});
