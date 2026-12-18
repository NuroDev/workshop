import { availableParallelism } from 'node:os';

import { coverage, oxfmt, oxlint, task } from '@nurodev/workspace/vite-plus';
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
			'workspace:check': task.check(),
			'workspace:format': task.format(),
			'workspace:lint': task.lint(),
			'workspace:test': task.test(),
			'workspace:test:coverage': task.test({
				coverage: true,
			}),
			'workspace:typecheck': task.typecheck(),
		},
	},
	test: {
		coverage: {
			include: ['packages/**/src/**/*.ts', 'workers/**/src/**/*.ts'],
			provider: coverage.provider,
			thresholds: coverage.thresholds,
		},
		maxWorkers: availableParallelism(),
		projects: [
			'packages/@nurodev/discord-rich-presence',
			'packages/@nurodev/workers-utils',
			'packages/@nurodev/workspace',
		],
		silent: 'passed-only',
	},
});
