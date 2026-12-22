import { coverage, task } from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

import pkg from '#/package.json' with { type: 'json' };

export default defineConfig({
	pack: {
		clean: true,
		deps: {
			neverBundle: ['cloudflare:workers'],
			onlyBundle: [],
		},
		dts: true,
		entry: {
			client: 'src/client.ts',
			gateway: 'src/gateway.ts',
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
					bindings: {
						DISCORD_BOT_TOKEN: 'env-token',
						DISCORD_USER_IDS: ' 1, 2 ',
						PRESENCE_BOT_TOKEN: 'renamed-token',
						PRESENCE_USER_ID: '3',
					},
					compatibilityDate: '2026-10-01',
					durableObjects: {
						DURABLE_DISCORD_PRESENCE: {
							className: 'DurableDiscordPresence',
							useSQLite: true,
						},
						GATEWAY_HOST: {
							className: 'GatewayHost',
							useSQLite: true,
						},
						GATEWAY_OFF_PRESENCE: {
							className: 'GatewayOffPresence',
							useSQLite: true,
						},
						HOOKED_PRESENCE: {
							className: 'HookedPresence',
							useSQLite: true,
						},
						REJECTING_PRESENCE: {
							className: 'RejectingPresence',
							useSQLite: true,
						},
						RENAMED_TOKEN_PRESENCE: {
							className: 'RenamedTokenPresence',
							useSQLite: true,
						},
						SWITCHABLE_PRESENCE: {
							className: 'SwitchablePresence',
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
		isolate: false,
		name: pkg.name,
		setupFiles: ['__tests__/setup.ts'],
	},
});
