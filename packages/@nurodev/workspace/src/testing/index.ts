import { describeCatalogs } from '#/testing/catalogs.ts';
import { describeManifests } from '#/testing/manifests.ts';
import { openRepository } from '#/testing/repository.ts';
import { describeWorkers } from '#/testing/workers.ts';
import { describeWorkspaces } from '#/testing/workspaces.ts';

export { dedent } from '#/testing/dedent.ts';

/**
 * Registers the tests that hold a pnpm and Vite+ repository to its shape: every
 * `package.json` takes its versions from a catalog or the workspace, and publishes what
 * it declares; the catalogs match the tools that Vite+ bundles; and every workspace has
 * tests. Call it from a test file and await it.
 *
 * @param options.root The repository root, ending in `/`
 * @param options.workspaces A glob, relative to the root, of the workspace folders
 */
export async function defineRepositoryTests({
	root,
	workspaces,
}: {
	root: URL;
	workspaces: string;
}): Promise<void> {
	const repository = openRepository(root);

	await describeManifests(repository, workspaces);
	describeCatalogs(repository);
	await describeWorkspaces(repository, workspaces);
}

/**
 * Registers the tests that hold the Workers of a repository to its shape: each one has a
 * `cloudflare.config.ts` and a `README.md`, the root `build:<name>`, `deploy:<name>`, and
 * `preview:<name>` scripts and the `worker` matrix of `.github/workflows/ci.yml` name
 * exactly the Workers, and no folder holds a Wrangler config. Call it from a test file
 * and await it.
 *
 * @param options.root The repository root, ending in `/`
 * @param options.workers A glob, relative to the root, of the Worker folders
 */
export async function defineWorkerTests({
	root,
	workers,
}: {
	root: URL;
	workers: string;
}): Promise<void> {
	await describeWorkers(openRepository(root), workers);
}
