import { defineConfig } from 'vitest/config';

// Hide repeated secret-source notices from each
// test pool while preserving Wrangler errors.
process.env.WRANGLER_LOG ??= 'error';

export default defineConfig({
	test: {
		// Keep forked workers below Node's shared output-stream listener limit.
		maxWorkers: 10,
		projects: [
			'packages/@discord/listener',
			'packages/@result/fetch',
			'packages/@vlr-gg/parser',
			'packages/@vlr-gg/vlr-client',
			'packages/@workers/utils',
			'workers/foundation',
			'workers/secretary',
			'workers/site',
			'workers/valor',
		],
		silent: 'passed-only',
	},
});
