import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * The site worker uses Astro's Cloudflare adapter, which pulls build-time
 * virtual imports (e.g. `virtual:astro-cloudflare:config`) into `src/worker.ts`.
 *
 * Those break `@cloudflare/vitest-pool-workers` because the pool loads the
 * worker's main script at test start.
 *
 * Since the Durable Objects in `src/` cannot be exercised without that build step,
 * we run tests in a plain Node environment and cover only runtime-agnostic utilities.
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
		name: 'site',
		passWithNoTests: true,
	},
});
