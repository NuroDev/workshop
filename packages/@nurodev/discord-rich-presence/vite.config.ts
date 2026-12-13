import { coverage, task } from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	pack: {
		clean: true,
		deps: {
			neverBundle: ['cloudflare:workers'],
		},
		dts: true,
		entry: {
			client: 'src/client.ts',
			index: 'src/index.ts',
		},
		exports: {
			devExports: true,
			enabled: true,
			packageJson: true,
		},
		format: 'esm',
	},
	plugins: lazyPlugins(async () => {
		const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
		return [
			cloudflareTest({
				main: './__tests__/worker.ts',
				miniflare: {
					compatibilityDate: '2026-10-01',
					durableObjects: {
						PRESENCE: 'TestRichPresence',
					},
				},
			}),
		];
	}),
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
		deps: {
			optimizer: {
				ssr: {
					enabled: true,
					include: [
						// The package's ESM entries wrap CommonJS, which the Workers runtime only loads once it is pre-bundled.
						'discord-api-types/v10',
					],
				},
			},
		},
		include: ['__tests__/**/*.test.ts'],
		name: '@nurodev/discord-rich-presence',
		setupFiles: ['__tests__/setup.ts'],
	},
});
