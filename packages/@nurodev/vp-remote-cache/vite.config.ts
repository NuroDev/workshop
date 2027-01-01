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
		},
	}),
	plugins: lazyPlugins(async () => {
		const {
			//
			cloudflareTest,
			readD1Migrations,
		} = await import('@cloudflare/vitest-plugin');
		return [
			cloudflareTest({
				main: './src/index.ts',
				miniflare: {
					bindings: {
						CACHE_TOKEN: 'test-cache-token',
						TEST_MIGRATIONS: await readD1Migrations(
							`${import.meta.dirname}/migrations`,
						),
					},
					compatibilityDate,
					compatibilityFlags: ['enable_request_signal', 'nodejs_compat'],
					d1Databases: ['INDEX'],
					r2Buckets: ['ARTIFACTS'],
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
		silent: 'passed-only',
	}),
});
