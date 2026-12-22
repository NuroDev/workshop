import { defineConfig } from 'vite-plus';

import pkg from '#/package.json' with { type: 'json' };
import * as vp from '#/vite-plus/index.ts';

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
			'task:build': vp.task.pack(),
			'task:dev': vp.task.pack({
				watch: true,
			}),
			'task:test': vp.task.test(),
			'task:test:coverage': vp.task.test({
				coverage: true,
			}),
			'task:test:watch': vp.task.test({
				watch: true,
			}),
			'task:typecheck': vp.task.typecheck(),
		},
	},
	test: vp.test(pkg, {
		isolate: false,
	}),
});
