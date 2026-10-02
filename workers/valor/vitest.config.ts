import { fileURLToPath } from 'node:url';

import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => ({
	plugins: [
		cloudflareTest({
			experimental: {
				newConfig: true,
			},
			main: './src/index.ts',
			miniflare: {
				bindings: {
					DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/test/test',
				},
				compatibilityFlags: [
					'enable_nodejs_fs_module',
					'enable_nodejs_http_modules',
					'enable_nodejs_perf_hooks_module',
					'enable_nodejs_process_v2',
					'enable_nodejs_tty_module',
					'enable_nodejs_v8_module',
				],
			},
			verbose: false,
		}),
	],
	resolve: {
		alias: {
			'@': fileURLToPath(new URL('./tests', import.meta.url)),
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@workers/valor',
		setupFiles: ['__tests__/setup.ts'],
	},
}));
