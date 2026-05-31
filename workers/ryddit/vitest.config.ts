import path from 'node:path';

import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: {
				configPath: './wrangler.jsonc',
			},
		}),
	],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, '__tests__'),
			'~': path.resolve(__dirname, 'src'),
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@workers/ryddit',
		setupFiles: ['__tests__/setup.ts'],
	},
});
