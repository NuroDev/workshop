import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			'packages/@valor/scraper',
			'packages/@valor/vlr-client',
			'workers/api',
		],
	},
});
