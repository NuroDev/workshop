import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			'packages/@discord/listener',
			'packages/@valor/parser',
			'packages/@valor/vlr-client',
			'packages/@workers/utils',
			'workers/foundation',
			'workers/site',
			'workers/valor',
		],
	},
});
