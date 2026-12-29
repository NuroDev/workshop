import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig(({ mode }) => ({
	build: {
		minify: true,
		rolldownOptions: {
			output: {
				// `jose` and `pino` read the names of errors from their classes.
				keepNames: true,
			},
		},
	},
	plugins: lazyPlugins(async () => {
		if (mode === 'test') return [];

		const { cloudflare } = await import('@cloudflare/vite-plugin');
		return [cloudflare()];
	}),
	resolve: {
		alias: {
			// Required for dev mode because pino (used by @atproto) doesn't work in Workers
			pino: 'pino/browser.js',
		},
	},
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
			'task:test': vp.task.test({
				dependsOn: ['task:build'],
			}),
			'task:test:coverage': vp.task.test({
				coverage: true,
				dependsOn: ['task:build'],
			}),
			'task:typecheck': vp.task.typecheck({
				dependsOn: ['task:cf-typegen'],
			}),
		},
	},
	test: vp.test({
		isolate: false,
	}),
}));
