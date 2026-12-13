import { availableParallelism } from 'node:os';

import { oxfmt, oxlint } from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

// Keep Wrangler errors visible without repeated secret-source notices.
process.env.WRANGLER_LOG ??= 'error';

export default defineConfig({
	fmt: oxfmt,
	lint: {
		env: oxlint.env,
		extends: [oxlint],
		ignorePatterns: oxlint.ignorePatterns,
	},
	run: {
		tasks: {
			'repo:check': {
				// Type-aware lint rules need built workspace packages and generated types.
				command: 'vp run -r task:typecheck && vp check',
			},
			'repo:format': {
				cache: false,
				command: 'vp fmt',
			},
			'repo:lint': {
				cache: false,
				command: 'vp lint --fix',
			},
			'repo:test': {
				cache: false,
				command: 'vp test run',
			},
		},
	},
	test: {
		// Keep forked workers below Node's shared output-stream listener limit.
		maxWorkers: availableParallelism(),
		projects: ['packages/@nurodev/workspace', 'workers/pds'],
		silent: 'passed-only',
	},
});
