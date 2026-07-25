import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

function source(path: string): string {
	return fileURLToPath(new URL(path, import.meta.url));
}

export default defineConfig({
	resolve: {
		alias: {
			// Resolve nanoflare (and its component packages) to workspace
			// sources so the test runs without a prior build.
			'@nanoflare/cli': source('../../packages/@nanoflare/cli/src/index.ts'),
			'@nanoflare/config': source('../../packages/@nanoflare/config/src/index.ts'),
			'@nanoflare/runtime': source(
				'../../packages/@nanoflare/runtime/src/index.ts',
			),
			'@nanoflare/worker-entry': source(
				'../../packages/@nanoflare/worker-entry/src/index.ts',
			),
			nanoflare: source('../../packages/nanoflare/src/index.ts'),
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@examples/hello-worker',
		testTimeout: 60_000,
	},
});
