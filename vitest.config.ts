import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			'packages/@valor/parser',
			'packages/@valor/vlr-client',
			'workers/valor',
		],
	},
});
