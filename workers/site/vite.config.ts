import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig(({ mode }) => ({
	build: {
		minify: true,
	},
	plugins: lazyPlugins(async () => {
		if (mode === 'test') return [];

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
			'task:preview': vp.task.script({
				dependsOn: [
					'task:build',
					'@workers/site-classic#task:build',
					'@workers/discord-presence#task:build',
				],
				file: 'scripts/preview.ts',
			}),
			'task:set-watch-paths': vp.task.setWatchPaths({
				configUrl: import.meta.url,
			}),
			'task:test': vp.task.test({
				dependsOn: [
					'task:build',
					'@workers/site-classic#task:build',
					'@workers/discord-presence#task:build',
				],
			}),
			'task:test:coverage': vp.task.test({
				coverage: true,
				dependsOn: [
					'task:build',
					'@workers/site-classic#task:build',
					'@workers/discord-presence#task:build',
				],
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
