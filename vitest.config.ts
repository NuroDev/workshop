import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			'packages/@discord/listener',
			'packages/@vlr-gg/parser',
			'packages/@vlr-gg/vlr-client',
			'packages/@workers/utils',
			'workers/foundation',
			'workers/odyssey-watch',
			'workers/site',
			'workers/valor',
		],
	},
});
