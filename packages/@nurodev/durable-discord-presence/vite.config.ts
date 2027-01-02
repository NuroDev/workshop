import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	pack: vp.pack({
		deps: {
			neverBundle: ['cloudflare:workers'],
			onlyBundle: [],
		},
		entry: {
			client: 'src/client.ts',
			config: 'src/config.ts',
			gateway: 'src/gateway.ts',
			index: 'src/index.ts',
			schemas: 'src/schemas.ts',
		},
	}),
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
					compatibilityDate,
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
			'task:build': vp.task.pack(),
			'task:dev': vp.task.pack({
				watch: true,
			}),
			'task:test': vp.task.test({
				maxWorkers: 3,
			}),
			'task:test:coverage': vp.task.test({
				coverage: true,
				maxWorkers: 3,
			}),
			'task:test:watch': vp.task.test({
				maxWorkers: 3,
				watch: true,
			}),
			'task:typecheck': vp.task.typecheck(),
		},
	},
	test: vp.test({
		deps: {
			optimizer: {
				ssr: {
					enabled: true,
					// Bundle the ESM wrapper and CommonJS enum re-exports together.
					include: ['discord-api-types/v10'],
				},
			},
		},
		isolate: false,
		setupFiles: ['__tests__/setup.ts'],
	}),
});
