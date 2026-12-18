import { glob } from 'node:fs/promises';
import { availableParallelism } from 'node:os';

import { coverage, oxfmt, oxlint, task } from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

// Keep Wrangler errors visible without repeated secret-source notices.
process.env.WRANGLER_LOG ??= 'error';

export default defineConfig(async () => {
	const testFolders = await Array.fromAsync(
		glob('{packages,workers}/**/__tests__', {
			exclude: ['**/node_modules/**'],
		}),
	);

	return {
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
			projects: testFolders.map((folder) => folder.replace(/\/__tests__$/u, '')),
			silent: 'passed-only',
		},
	};
});
