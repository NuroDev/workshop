import { fileURLToPath } from 'node:url';

import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// `wrangler.jsonc` marks `DISCORD_BOT_TOKEN` as a required secret, which the
// config loader warns about (once per parse) when it is not in the environment.
// The worker reads its value from the Miniflare binding below; this just
// satisfies the loader's check so the warning does not spam the test output.
process.env.DISCORD_BOT_TOKEN ??= 'test-bot-token';

export default defineConfig(async () => ({
	plugins: [
		cloudflareTest({
			miniflare: {
				bindings: {
					DISCORD_BOT_TOKEN: 'test-bot-token',
					DISCORD_CAREERS_CHANNEL_ID: '123456789',
					DISCORD_EVENTS_CHANNEL_ID: '987654321',
					DISCORD_PUBLIC_KEY: '00',
				},
				compatibilityFlags: [
					'enable_nodejs_fs_module',
					'enable_nodejs_http_modules',
					'enable_nodejs_perf_hooks_module',
					'enable_nodejs_process_v2',
					'enable_nodejs_tty_module',
					'enable_nodejs_v8_module',
				],
				kvNamespaces: ['CAREERS_STATE', 'EVENT_STATE'],
			},
			remoteBindings: false,
			verbose: false,
			wrangler: {
				configPath: './wrangler.jsonc',
			},
		}),
	],
	resolve: {
		alias: {
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@workers/secretary',
		setupFiles: ['__tests__/setup.ts'],
	},
}));
