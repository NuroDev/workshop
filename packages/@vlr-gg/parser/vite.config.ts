import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite-plus';

export default defineConfig({
	pack: {
		clean: true,
		dts: true,
		entry: {
			index: 'src/index.ts',
			'types/index': 'src/types.ts',
		},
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
				cache: false,
				command: 'vp test run',
			},
			'task:test:coverage': {
				cache: false,
				command: 'vp test run --coverage',
			},
			'task:test:watch': {
				cache: false,
				command: 'vp test',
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
		coverage: {
			include: ['src/**/*.ts'],
			provider: 'v8',
		},
		include: ['__tests__/**/*.test.ts'],
		name: '@vlr-gg/parser',
	},
});
