import { nanoflareTest } from '@nanoflare/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [nanoflareTest()],
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: 'pool-project',
	},
});
