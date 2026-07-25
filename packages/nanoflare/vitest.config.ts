import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

function source(path: string): string {
	return fileURLToPath(new URL(path, import.meta.url));
}

export default defineConfig({
	resolve: {
		alias: {
			// Component packages resolve to their sources so the smoke test
			// runs without a prior build.
			'@nanoflare/cli': source('../@nanoflare/cli/src/index.ts'),
			'@nanoflare/config': source('../@nanoflare/config/src/index.ts'),
			'@nanoflare/runtime': source('../@nanoflare/runtime/src/index.ts'),
			'@nanoflare/worker-entry': source('../@nanoflare/worker-entry/src/index.ts'),
			'~': source('./src'),
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: 'nanoflare',
	},
});
