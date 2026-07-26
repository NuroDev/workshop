import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Component packages resolve through their real exports maps (to `dist`), so
// the export-surface test checks what consumers actually import.
export default defineConfig({
	resolve: {
		alias: {
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: 'nanoflare',
	},
});
