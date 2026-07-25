import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: {
		alias: {
			// Sibling workspace packages resolve to their sources so tests run
			// without a prior build (their internal imports are relative, not `~`).
			'@nanoflare/config': fileURLToPath(
				new URL('../config/src/index.ts', import.meta.url),
			),
			'@nanoflare/runtime': fileURLToPath(
				new URL('../runtime/src/index.ts', import.meta.url),
			),
			'@nanoflare/worker-entry': fileURLToPath(
				new URL('../worker-entry/src/index.ts', import.meta.url),
			),
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	test: {
		coverage: {
			include: ['src/**/*.ts'],
			provider: 'v8',
		},
		include: ['__tests__/**/*.test.ts'],
		name: '@nanoflare/cli',
		testTimeout: 60_000,
	},
});
