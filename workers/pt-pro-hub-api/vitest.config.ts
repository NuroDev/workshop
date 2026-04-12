import path from 'node:path';

import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig(() => ({
	plugins: [
		cloudflareTest({
			miniflare: {
				bindings: {
					ADMIN_API_KEY: 'test-admin-key',
					BETTER_AUTH_SECRET: 'test-secret',
					CF_ACCOUNT_ID: 'test-account',
					CF_API_TOKEN: 'test-token',
					STRIPE_SECRET_KEY: 'sk_test_fake',
					STRIPE_WEBHOOK_SECRET: 'whsec_test_fake',
				},
				d1Databases: ['CONTROL_PLANE_DB'],
				r2Buckets: ['R2_BUCKET'],
			},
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
		name: 'pt-pro-hub-api',
		setupFiles: ['__tests__/setup.ts'],
	},
}));
