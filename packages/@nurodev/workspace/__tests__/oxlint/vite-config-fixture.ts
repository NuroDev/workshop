import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { afterAll } from 'vite-plus/test';

const FIXTURE_ROOT = pathToFileURL(`${mkdtempSync(`${tmpdir()}/oxlint-plugin-`)}/`);

mkdirSync(new URL('workspaces/tested/__tests__/', FIXTURE_ROOT), { recursive: true });
mkdirSync(new URL('workspaces/unchecked/__tests__/', FIXTURE_ROOT), { recursive: true });
mkdirSync(new URL('workspaces/untested/', FIXTURE_ROOT), { recursive: true });
mkdirSync(new URL('workers/configured/', FIXTURE_ROOT), { recursive: true });
mkdirSync(new URL('workers/unconfigured/', FIXTURE_ROOT), { recursive: true });
mkdirSync(new URL('workers/wrangled/', FIXTURE_ROOT), { recursive: true });
writeFileSync(new URL('pnpm-workspace.yaml', FIXTURE_ROOT), '');
writeFileSync(new URL('workers/configured/cloudflare.config.ts', FIXTURE_ROOT), '');
writeFileSync(new URL('workers/wrangled/cloudflare.config.ts', FIXTURE_ROOT), '');
writeFileSync(new URL('workers/wrangled/wrangler.jsonc', FIXTURE_ROOT), '{}');
writeFileSync(new URL('workspaces/tested/package.json', FIXTURE_ROOT), '{}');
writeFileSync(new URL('workspaces/tested/__tests__/tsconfig.json', FIXTURE_ROOT), '{}');
writeFileSync(new URL('workspaces/unchecked/package.json', FIXTURE_ROOT), '{}');
writeFileSync(new URL('workspaces/untested/package.json', FIXTURE_ROOT), '{}');

afterAll(() => {
	rmSync(FIXTURE_ROOT, {
		force: true,
		recursive: true,
	});
});

/**
 * The `vite.config.ts` beside `pnpm-workspace.yaml`.
 */
export const rootConfig = fileURLToPath(new URL('vite.config.ts', FIXTURE_ROOT));
/**
 * The `vite.config.ts` of a workspace that has a `__tests__` folder.
 */
export const testedConfig = fileURLToPath(
	new URL('workspaces/tested/vite.config.ts', FIXTURE_ROOT),
);
/**
 * The `vite.config.ts` of a workspace whose `__tests__` folder has no `tsconfig.json`.
 */
export const uncheckedConfig = fileURLToPath(
	new URL('workspaces/unchecked/vite.config.ts', FIXTURE_ROOT),
);
/**
 * The `vite.config.ts` of a workspace that has no tests.
 */
export const untestedConfig = fileURLToPath(
	new URL('workspaces/untested/vite.config.ts', FIXTURE_ROOT),
);
/**
 * A source file of a workspace, which is not a config file.
 */
export const sourceFile = fileURLToPath(
	new URL('workspaces/tested/src/index.ts', FIXTURE_ROOT),
);
/**
 * The `vite.config.ts` of a Worker that has a `cloudflare.config.ts`.
 */
export const configuredWorkerConfig = fileURLToPath(
	new URL('workers/configured/vite.config.ts', FIXTURE_ROOT),
);
/**
 * The `vite.config.ts` of a Worker that has no `cloudflare.config.ts`.
 */
export const unconfiguredWorkerConfig = fileURLToPath(
	new URL('workers/unconfigured/vite.config.ts', FIXTURE_ROOT),
);
/**
 * The `vite.config.ts` of a Worker that has a `cloudflare.config.ts` and a Wrangler
 * config.
 */
export const wrangledWorkerConfig = fileURLToPath(
	new URL('workers/wrangled/vite.config.ts', FIXTURE_ROOT),
);
