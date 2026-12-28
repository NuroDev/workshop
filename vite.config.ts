import { glob } from 'node:fs/promises';
import { availableParallelism } from 'node:os';

import * as vp from '@nurodev/workspace/vite-plus';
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
		fmt: vp.oxfmt,
		lint: {
			env: vp.oxlint.env,
			extends: [vp.oxlint],
			ignorePatterns: vp.oxlint.ignorePatterns,
		},
		run: {
			tasks: {
				'workspace:build': vp.task.workspace.build(),
				'workspace:cf-typegen': vp.task.workspace.typegen(),
				'workspace:check': vp.task.workspace.check({
					dependsOn: ['workspace:knip'],
				}),
				'workspace:dev': vp.task.workspace.dev(),
				'workspace:format': vp.task.workspace.format(),
				'workspace:knip': vp.task.workspace.knip(),
				'workspace:lint': vp.task.workspace.lint(),
				'workspace:set-watch-paths': vp.task.workspace.setWatchPaths(),
				'workspace:test': vp.task.workspace.test(),
				'workspace:test:coverage': vp.task.workspace.test({
					coverage: true,
				}),
				'workspace:typecheck': vp.task.workspace.typecheck(),
			},
		},
		staged: vp.staged,
		test: {
			coverage: {
				exclude: vp.coverage.exclude,
				include: ['packages/**/src/**/*.ts', 'workers/**/src/**/*.ts'],
				provider: vp.coverage.provider,
				thresholds: vp.coverage.thresholds,
			},
			maxWorkers: availableParallelism(),
			projects: testFolders.map((folder) => folder.replace(/\/__tests__$/u, '')),
			silent: 'passed-only',
		},
	};
});
