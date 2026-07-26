import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: {
		alias: {
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	test: {
		coverage: {
			include: ['src/**/*.ts'],
			provider: 'v8',
		},
		// Fixtures are themselves `*.test.ts` files, meant to run inside workerd
		// via the harness — never directly in Node.
		exclude: ['**/fixtures/**'],
		include: ['__tests__/**/*.test.ts'],
		name: '@nanoflare/vitest',
		// Bundles the Vitest runner and boots workerd for each case.
		testTimeout: 60_000,
	},
});
