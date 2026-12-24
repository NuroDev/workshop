import { availableParallelism } from 'node:os';

import type { UserConfig } from 'vite-plus';

import { coverage } from '#/vite-plus/coverage.ts';

type TestConfig = NonNullable<UserConfig['test']>;

/**
 * Configures the test project of a workspace, with the shared coverage config, running
 * every `*.test.ts` file in `__tests__` on at most 6 workers. It sets no name, so that
 * Vitest names the project after the `package.json` beside the config.
 *
 * Every project of one `vp test` process must share its worker count, so a workspace sets
 * its own on its `task:test`, not here.
 *
 * @param options Vitest options that only this workspace needs
 * @returns The `test` config
 */
export function test(options: Omit<TestConfig, 'coverage' | 'name'> = {}): TestConfig {
	return {
		include: ['__tests__/**/*.test.ts'],
		// Every worker fetches transforms from the one Vite server, so past 6 they contend.
		maxWorkers: Math.min(6, availableParallelism()),
		...options,
		coverage,
	};
}
