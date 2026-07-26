import { fileURLToPath } from 'node:url';

import { workerSource } from '@nanoflare/bundle/plugin';
import { defineConfig } from 'vitest/config';

// Sibling `@nanoflare/*` packages resolve through their real exports maps (to
// `dist`), not their sources: tests then exercise the same module graph a
// consumer gets, including build-time transforms like `?worker-source`.
// `turbo run test` builds dependencies first via `^build`.
export default defineConfig({
	// `?worker-source` is a build-time transform, so the plugin belongs here too.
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
		name: '@nanoflare/cli',
		testTimeout: 60_000,
	},
});
