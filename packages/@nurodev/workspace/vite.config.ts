import { defineConfig } from 'vite-plus';

import { coverage, task } from '#/vite-plus/index.ts';

export default defineConfig({
	pack: {
		clean: true,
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
		coverage,
		include: ['__tests__/**/*.test.ts'],
		// The tests share no global state, so files can reuse a worker.
		isolate: false,
		name: '@nurodev/workspace',
	},
});
