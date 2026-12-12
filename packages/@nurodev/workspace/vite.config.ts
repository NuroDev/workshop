import { defineConfig } from 'vite-plus';

export default defineConfig({
	pack: {
		clean: true,
		dts: true,
		entry: {
			index: 'src/index.ts',
			'vite-plus': 'src/vite-plus.ts',
		},
		exports: {
			packageJson: true,
			enabled: true,
			customExports: (exports) => {
				Object.assign(exports, {
					'./tsconfig.json': './tsconfig.base.json',
				});
				return Object.fromEntries(Object.entries(exports).toSorted());
			},
		},
		format: 'esm',
	},
	plugins: [],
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
				command: 'tsc --noEmit -p tsconfig.json -p __tests__/tsconfig.json',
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
		name: '@nurodev/workspace',
	},
});
