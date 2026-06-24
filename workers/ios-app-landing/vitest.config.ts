import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * Astro's Cloudflare adapter injects build-time virtual imports into
 * `src/worker.ts` that `@cloudflare/vitest-pool-workers` cannot resolve.
 * We run tests in plain Node and scope coverage to runtime-agnostic utilities.
 * See `workers/site/plans/decisions.md` for the original rationale.
 */
export default defineConfig({
	resolve: {
		alias: {
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	test: {
		coverage: {
			include: ['src/utils/**/*.ts'],
			provider: 'v8',
		},
		include: ['__tests__/**/*.test.ts'],
		name: 'ios-app-landing',
		passWithNoTests: true,
	},
});
