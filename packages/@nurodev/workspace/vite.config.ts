import { defineConfig } from 'vite-plus';

import { task } from '#/vite-plus/index.ts';

export default defineConfig({
	pack: {
		clean: true,
		deps: {
			onlyBundle: ['@oxlint/plugins'],
		},
		dts: true,
		entry: {
			index: 'src/index.ts',
			'oxlint/plugin': 'src/oxlint/plugin.ts',
			'vite-plus': 'src/vite-plus/index.ts',
		},
		exports: {
			customExports: (exports) => {
				Object.assign(exports, {
					'./tsconfig.json': './tsconfig.base.json',
				});
				return Object.fromEntries(
					Object.entries(exports).toSorted(([a], [b]) => a.localeCompare(b)),
				);
			},
			devExports: true,
			enabled: true,
			packageJson: true,
		},
		format: 'esm',
	},
	plugins: [],
	run: {
		tasks: {
			'task:build': task.pack(),
			'task:dev': task.pack({
				watch: true,
			}),
			'task:test': task.test(),
			'task:test:coverage': task.test({
				coverage: true,
			}),
			'task:test:watch': task.test({
				watch: true,
			}),
			'task:typecheck': task.typecheck({
				projects: ['tsconfig.json', '__tests__/tsconfig.json'],
			}),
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
