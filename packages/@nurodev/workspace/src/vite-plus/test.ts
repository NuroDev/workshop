import type { UserConfig } from 'vite-plus';

import { coverage } from '#/vite-plus/coverage.ts';

type TestConfig = NonNullable<UserConfig['test']>;

/**
 * Configures the test project of a workspace: named after its package, with the shared
 * coverage config, and running every `*.test.ts` file in `__tests__`.
 *
 * @param pkg The workspace's `package.json`
 * @param options Vitest options that only this workspace needs
 * @returns The `test` config
 */
export function test(
	pkg: { name: string },
	options: Omit<TestConfig, 'coverage' | 'name'> = {},
): TestConfig {
	return {
		include: ['__tests__/**/*.test.ts'],
		...options,
		coverage,
		name: pkg.name,
	};
}
