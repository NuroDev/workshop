import { createFixture } from '#/tests/oxlint/fixture.ts';

const resolveFixture = createFixture({
	'pnpm-workspace.yaml': '',
	'workers/configured/cloudflare.config.ts': '',
	'workers/wrangled/cloudflare.config.ts': '',
	'workers/wrangled/wrangler.jsonc': '{}',
	'workspaces/tested/__tests__/tsconfig.json': '{}',
	'workspaces/tested/package.json': '{}',
	'workspaces/unchecked/__tests__/index.test.ts': '',
	'workspaces/unchecked/package.json': '{}',
	'workspaces/untested/package.json': '{}',
});

/**
 * The `vite.config.ts` beside `pnpm-workspace.yaml`.
 */
export const rootConfig = resolveFixture('vite.config.ts');
/**
 * The `vite.config.ts` of a workspace that has a `__tests__` folder.
 */
export const testedConfig = resolveFixture('workspaces/tested/vite.config.ts');
/**
 * The `vite.config.ts` of a workspace whose `__tests__` folder has no `tsconfig.json`.
 */
export const uncheckedConfig = resolveFixture('workspaces/unchecked/vite.config.ts');
/**
 * The `vite.config.ts` of a workspace that has no tests.
 */
export const untestedConfig = resolveFixture('workspaces/untested/vite.config.ts');
/**
 * A source file of a workspace, which is not a config file.
 */
export const sourceFile = resolveFixture('workspaces/tested/src/index.ts');
/**
 * The `vite.config.ts` of a Worker that has a `cloudflare.config.ts`.
 */
export const configuredWorkerConfig = resolveFixture('workers/configured/vite.config.ts');
/**
 * The `vite.config.ts` of a Worker that has no `cloudflare.config.ts`.
 */
export const unconfiguredWorkerConfig = resolveFixture(
	'workers/unconfigured/vite.config.ts',
);
/**
 * The `vite.config.ts` of a Worker that has a `cloudflare.config.ts` and a Wrangler
 * config.
 */
export const wrangledWorkerConfig = resolveFixture('workers/wrangled/vite.config.ts');
