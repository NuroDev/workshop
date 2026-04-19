import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			'packages/@nurodev/dora',
			'packages/@nurodev/worker-utils',
			'packages/@valor/database',
			'packages/@valor/parser',
			'packages/@valor/vlr-client',
			'packages/@valor/workflows',
			'workers/foundation',
			'workers/site',
			'workers/valor',
		],
	},
});
