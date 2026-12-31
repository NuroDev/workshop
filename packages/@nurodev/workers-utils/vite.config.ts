import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	pack: vp.pack({
		deps: {
			neverBundle: ['cloudflare:workers'],
			onlyBundle: ['@standard-schema/spec'],
		},
		entry: {
			discord: 'src/discord.ts',
			fetch: 'src/fetch.ts',
			id: 'src/id.ts',
			index: 'src/index.ts',
			json: 'src/json.ts',
			logger: 'src/logger.ts',
			queues: 'src/queues.ts',
			scheduled: 'src/scheduled.ts',
		},
	}),
	plugins: lazyPlugins(async () => {
		const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
		return [
			cloudflareTest({
				miniflare: {
					compatibilityDate,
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
	test: vp.test({
		isolate: false,
		setupFiles: ['__tests__/setup.ts'],
	}),
});
