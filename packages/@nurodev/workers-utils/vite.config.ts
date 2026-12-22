import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

import pkg from '#/package.json' with { type: 'json' };

export default defineConfig({
	pack: {
		clean: true,
		deps: {
			neverBundle: ['cloudflare:workers'],
			onlyBundle: ['@standard-schema/spec'],
		},
		dts: true,
		entry: {
			fetch: 'src/fetch.ts',
			index: 'src/index.ts',
			json: 'src/json.ts',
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
	plugins: lazyPlugins(async () => {
		const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
		return [
			cloudflareTest({
				miniflare: {
					compatibilityDate: '2026-10-01',
					queueProducers: {
						MY_QUEUE: 'my-queue',
					},
				},
			}),
		];
	}),
	run: {
		tasks: {
			'task:build': vp.task.pack(),
			'task:dev': vp.task.pack({
				watch: true,
			}),
			'task:test': vp.task.test(),
			'task:test:coverage': vp.task.test({
				coverage: true,
			}),
			'task:test:watch': vp.task.test({
				watch: true,
			}),
			'task:typecheck': vp.task.typecheck(),
		},
	},
	test: vp.test(pkg, {
		isolate: false,
		setupFiles: ['__tests__/setup.ts'],
	}),
});
