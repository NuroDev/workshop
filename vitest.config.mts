import { defineConfig } from 'vitest/config';

// Hide repeated secret-source notices from each
// test pool while preserving Wrangler errors.
process.env.WRANGLER_LOG ??= 'error';

export default defineConfig({
	test: {
		projects: [
			'packages/@discord/listener',
			'packages/@vlr-gg/parser',
			'packages/@vlr-gg/vlr-client',
			'packages/@workers/utils',
			'workers/foundation',
			'workers/site',
			'workers/valor',
		],
		silent: 'passed-only',
	},
});
