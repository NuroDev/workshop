import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	pack: vp.pack({
		deps: {
			neverBundle: ['cloudflare:workers'],
			onlyBundle: [],
		},
		entry: {
			client: 'src/client.ts',
			index: 'src/index.ts',
			parser: 'src/parser.ts',
			workflows: 'src/workflows.ts',
		},
	}),
	plugins: lazyPlugins(async () => {
		const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
		return [
			cloudflareTest({
				main: './__tests__/worker.ts',
				miniflare: {
					bindings: {
						VLR_LIVE: process.env.VLR_LIVE ?? '',
					},
					compatibilityDate,
					workflows: {
						QUIET_TRACKER: {
							className: 'QuietTracker',
							name: 'quiet-tracker',
						},
						TRACKER: {
							className: 'TestTracker',
							name: 'test-tracker',
						},
					},
				},
				// A failed step is logged as an uncaught exception, and the tests fail steps on purpose.
				verbose: false,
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
