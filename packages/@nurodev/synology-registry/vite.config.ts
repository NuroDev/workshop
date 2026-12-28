import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	pack: vp.pack({
		deps: {
			onlyBundle: [],
		},
		entry: {
			index: 'src/index.ts',
			tar: 'src/lib/tar.ts',
		},
	}),
	plugins: lazyPlugins(async () => {
		const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
		return [
			cloudflareTest({
				main: './__tests__/worker.ts',
				miniflare: {
					compatibilityDate,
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
		deps: {
			optimizer: {
				ssr: {
					enabled: true,
					include: [
						'@hono/zod-validator',
						'better-result',
						'hono/factory',
						'zod',
					],
				},
			},
		},
		isolate: false,
		setupFiles: ['__tests__/setup.ts'],
	}),
});
