import { fileURLToPath } from 'node:url';

import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

// `wrangler.jsonc` marks `DISCORD_WEBHOOK_URL` as a required secret, which the
// config loader warns about (once per parse) when it is not in the environment.
// The worker reads its value from the Miniflare binding below; this just
// satisfies the loader's check so the warning does not spam the test output.
process.env.DISCORD_WEBHOOK_URL ??= 'https://discord.com/api/webhooks/1/test-token';

export default defineConfig(async () => ({
	plugins: [
		cloudflareTest({
			miniflare: {
				bindings: {
					DISCORD_MENTION: '@here',
					DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/1/test-token',
				},
				compatibilityFlags: [
					'enable_nodejs_fs_module',
					'enable_nodejs_http_modules',
					'enable_nodejs_perf_hooks_module',
					'enable_nodejs_process_v2',
					'enable_nodejs_tty_module',
					'enable_nodejs_v8_module',
				],
				kvNamespaces: ['SEAT_STATE'],
			},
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
		name: '@workers/odyssey-watch',
		setupFiles: ['__tests__/setup.ts'],
	},
}));
