import { defineConfig } from 'vite-plus';

import * as vp from '#/vite-plus/index.ts';

export default defineConfig({
	pack: vp.pack({
		entry: {
			'bin/forge': 'src/bin/forge.ts',
			cloudflare: 'src/cloudflare.ts',
			forge: 'src/forge/index.ts',
			'forge/clean': 'src/forge/clean.ts',
			index: 'src/index.ts',
			'oxlint/plugin': 'src/oxlint/plugin.ts',
			testing: 'src/testing/index.ts',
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
		},
	}),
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
	test: vp.test({
		isolate: false,
	}),
});
