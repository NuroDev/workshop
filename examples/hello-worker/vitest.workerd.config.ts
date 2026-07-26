import { nanoflareTest } from '@nanoflare/vitest';
import { defineConfig } from 'vitest/config';

// Tests under `__tests__/workerd/` run INSIDE workerd, so they can import the
// worker module and call its handler directly. A Vitest project gets exactly
// one pool, which is why these live in their own config alongside the
// Node-side tests in `vitest.config.ts`.
export default defineConfig({
	plugins: [nanoflareTest()],
	test: {
		include: ['__tests__/workerd/**/*.test.ts'],
		name: '@examples/hello-worker (workerd)',
	},
});
