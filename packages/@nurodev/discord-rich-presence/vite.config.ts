import { coverage, task } from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	pack: {
		clean: true,
		deps: {
			neverBundle: [],
			onlyBundle: [],
		},
		dts: true,
		entry: {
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
						GATEWAY_HOST: {
							className: 'GatewayHost',
							useSQLite: true,
						},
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
			'task:typecheck': task.typecheck(),
		},
	},
	test: {
		coverage,
		deps: {
			optimizer: {
				ssr: {
					enabled: true,
					// Bundle the ESM wrapper and CommonJS enum re-exports together.
					include: ['discord-api-types/v10'],
				},
			},
		},
		include: ['__tests__/**/*.test.ts'],
		name: '@nurodev/discord-rich-presence',
		setupFiles: ['__tests__/setup.ts'],
	},
});
