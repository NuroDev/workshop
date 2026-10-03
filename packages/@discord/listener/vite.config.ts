import { fileURLToPath } from 'node:url';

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
			listener: 'src/listener.ts',
			websockets: 'src/websockets.ts',
		},
		exports: true,
		format: 'esm',
	},
	resolve: {
		alias: {
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	run: {
		tasks: {
			'task:build': {
				command: 'vp pack',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:dev': {
				cache: false,
				command: 'vp pack --watch --no-clean',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:test': {
				command: 'vp test run',
			},
			'task:test:coverage': {
				command: 'vp test run --coverage',
			},
			'task:typecheck': {
				command: 'tsc --noEmit',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@discord/listener',
		setupFiles: ['__tests__/setup.ts'],
	},
});
