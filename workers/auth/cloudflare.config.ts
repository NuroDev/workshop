import { bindings, defineConfig } from 'cf/config';

import * as entrypoint from './src/index' with { type: 'cf-worker' };

const WORKER_NAME = 'auth';

// Placeholder database IDs: this Worker has no Cloudflare resources yet.
// Create the databases and replace these before the first deploy.
const PRODUCTION_DATABASE_ID = '00000000-0000-4000-8000-000000000000';
const PREVIEW_DATABASE_ID = '00000000-0000-4000-8000-000000000001';

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate: '2026-10-01',
		compatibilityFlags: ['nodejs_compat'],
		entrypoint,
		env: {
			// Test-only sign-in for the OpenID conformance suite. Declared only for
			// `vite dev`, so production and preview builds cannot bind it.
			...(ctx.mode === 'development' && { AUTH_TEST_SIGN_IN: bindings.secret() }),
			BETTER_AUTH_SECRET: bindings.secret(),
			BETTER_AUTH_URL: bindings.secret(),
			DB: bindings.d1(
				ctx.isPreview
					? { id: PREVIEW_DATABASE_ID, name: `${WORKER_NAME}-preview-data` }
					: { id: PRODUCTION_DATABASE_ID, name: `${WORKER_NAME}-data` },
			),
		},
		name: WORKER_NAME,
		observability: {
			enabled: true,
			issues: {
				enabled: true,
			},
			logs: {
				enabled: true,
			},
		},
	},
}));
