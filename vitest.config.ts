import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			'packages/@nurodev/dora',
			'packages/@valor/parser',
			'packages/@valor/vlr-client',
			'packages/@valor/workflows',
			'workers/valor',
		],
	},
});
