import { defineConfig } from 'vitest/config';

// No workspace-source aliases here on purpose: an example should resolve
// `nanoflare` exactly the way an external consumer does, through the package
// exports map. That means the packages must be built first — `turbo run test`
// orders this via the `build` dependency.
export default defineConfig({
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@examples/hello-worker',
		testTimeout: 60_000,
	},
});
