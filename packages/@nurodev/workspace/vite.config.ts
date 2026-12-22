import { defineConfig } from 'vite-plus';

import pkg from '#/package.json' with { type: 'json' };
import { coverage, task } from '#/vite-plus/index.ts';

export default defineConfig({
	pack: {
		clean: true,
		dts: true,
		entry: {
			'bin/forge': 'src/bin/forge.ts',
			forge: 'src/forge/index.ts',
			'forge/clean': 'src/forge/clean.ts',
			index: 'src/index.ts',
			'oxlint/plugin': 'src/oxlint/plugin.ts',
			'vite-plus': 'src/vite-plus/index.ts',
		},
		exports: {
			bin: {
				forge: './src/bin/forge.ts',
			},
			customExports: (exports) => {
				Object.assign(exports, {
					'./tsconfig.json': './tsconfig.base.json',
				});
				return Object.fromEntries(
					Object.entries(exports)
						.filter(([key]) => !key.startsWith('./bin/'))
						.toSorted(([a], [b]) => a.localeCompare(b)),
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
			'task:typecheck': task.typecheck(),
		},
	},
	test: {
		coverage,
		include: ['__tests__/**/*.test.ts'],
		isolate: false,
		name: pkg.name,
	},
});
