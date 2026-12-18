import { glob, rm } from 'node:fs/promises';

// The repository root plus the `packages` globs in `pnpm-workspace.yaml`.
const WORKSPACES = '{.,packages/*,packages/@nurodev/*,workers/*}';

// Everything here is recreated by `pnpm install`, a build, a test run, or `pnpm cf-typegen`.
// Local Worker data in `.cloudflare/state` and `.env` files are not.
const PATTERNS = [
	`${WORKSPACES}/{coverage,dist,node_modules}`,
	`${WORKSPACES}/**/*.tsbuildinfo`,
	'workers/*/.cloudflare/{output,types}',
] as const satisfies Array<string>;

const paths = await Array.fromAsync(
	glob(PATTERNS, {
		exclude: ['**/node_modules/**'],
	}),
);

await Promise.all(
	paths.map(async (path) =>
		rm(path, {
			force: true,
			recursive: true,
		}),
	),
);
