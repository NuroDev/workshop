import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig(({ mode }) => ({
	build: {
		minify: true,
	},
	plugins: lazyPlugins(async () => {
		if (mode === 'test') {
			const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
			return [
				cloudflareTest({
					config: true,
					// The plugin cannot resolve the `#/` alias that the config names its entrypoint by.
					main: './src/index.ts',
					miniflare: {
						bindings: {
							DISCORD_WEBHOOK_URL: `https://discord.com/api/webhooks/123456789/test-webhook-token`,
							NPM_STAGE_TOKEN: 'test-npm-token',
						},
						workflows: {
							TEST_RELEASE_NOTIFIER: {
								className: 'ReleaseNotifierWorkflow',
								name: 'release-notifier',
							},
						},
					},
					// A failed step is logged as an uncaught exception, and the tests fail steps on purpose.
					verbose: false,
				}),
			];
		}

		const { cloudflare } = await import('@cloudflare/vite-plugin');
		return [cloudflare()];
	}),
	run: {
		tasks: {
			'task:build': vp.task.build(),
			'task:cf-typegen': vp.task.typegen(),
			'task:deploy': vp.task.deploy(),
			'task:deploy:preview': vp.task.deploy({
				preview: true,
			}),
			'task:dev': vp.task.dev(),
			'task:preview': vp.task.preview(),
			'task:set-watch-paths': vp.task.setWatchPaths({
				configUrl: import.meta.url,
			}),
			'task:test': vp.task.test(),
			'task:test:coverage': vp.task.test({
				coverage: true,
			}),
			'task:test:watch': vp.task.test({
				watch: true,
			}),
			'task:typecheck': vp.task.typecheck({
				dependsOn: ['task:cf-typegen'],
			}),
		},
	},
	test: vp.test({
		isolate: false,
		setupFiles: ['__tests__/setup.ts'],
	}),
}));
