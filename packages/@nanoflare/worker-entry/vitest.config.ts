import { fileURLToPath } from 'node:url';

import { workerSource } from '@nanoflare/bundle/plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// Tests import `src/index.ts`, which pulls in a `?worker-source` module;
	// the same plugin resolves it here as it does at build time.
	plugins: [workerSource()],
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
		include: ['__tests__/**/*.test.ts'],
		name: '@nanoflare/worker-entry',
	},
});
