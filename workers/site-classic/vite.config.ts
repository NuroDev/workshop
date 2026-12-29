import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	run: {
		tasks: {
			'task:astro-check': vp.task.astro('check', {
				dependsOn: ['task:cf-typegen'],
			}),
			'task:build': vp.task.astro('build'),
			'task:cf-typegen': vp.task.typegen(),
			'task:deploy': vp.task.deploy(),
			'task:deploy:preview': vp.task.deploy({
				preview: true,
			}),
			'task:dev': vp.task.astro('dev'),
			'task:preview': vp.task.astro('preview'),
			'task:set-watch-paths': vp.task.setWatchPaths({
				configUrl: import.meta.url,
			}),
			'task:test': vp.task.test({
				dependsOn: ['task:build', '@workers/discord-presence#task:build'],
			}),
			'task:test:coverage': vp.task.test({
				coverage: true,
				dependsOn: ['task:build', '@workers/discord-presence#task:build'],
			}),
			'task:test:visual': vp.task.testVisual(),
			'task:typecheck': vp.task.typecheck({
				dependsOn: ['task:astro-check'],
			}),
		},
	},
	test: vp.test({
		isolate: false,
	}),
});
