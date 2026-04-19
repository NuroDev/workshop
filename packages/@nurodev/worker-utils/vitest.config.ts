import path from 'node:path';

import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		cloudflareTest({
			main: path.resolve(__dirname, './__tests__/test-worker.ts'),
			miniflare: {
				compatibilityDate: '2026-04-01',
				compatibilityFlags: ['nodejs_compat'],
			},
		}),
	],
	resolve: {
		alias: {
			'~': path.resolve(__dirname, './src'),
		},
	},
	test: {
		coverage: {
			include: ['src/**/*.ts'],
			provider: 'v8',
		},
		include: ['__tests__/**/*.test.ts'],
		name: '@nurodev/worker-utils',
	},
});
