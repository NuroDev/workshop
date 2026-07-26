import { nanoflareTest } from '@nanoflare/vitest';
import { defineConfig } from 'vitest/config';

// Tests run inside workerd, not Node: a worker should be exercised in the
// runtime it actually ships to. The plugin swaps Vitest's pool for one that
// bundles each test file with the worker and runs it in workerd.
export default defineConfig({
	plugins: [nanoflareTest()],
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@examples/hello-worker',
		testTimeout: 60_000,
	},
});
