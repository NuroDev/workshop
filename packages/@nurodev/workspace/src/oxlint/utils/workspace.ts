import { existsSync, readdirSync } from 'node:fs';

const SKIPPED_DIRECTORY = /^(?:\..*|node_modules)$/u;

/**
 * Lists the workspaces under a directory.
 *
 * A workspace is a directory that holds a `package.json`. The search does not look inside
 * a workspace for another one.
 *
 * @param directory File URL of the directory to search, with a trailing slash
 * @param prefix Path of the directory relative to the repository root
 * @returns The path of each workspace, relative to the repository root
 */
export function listWorkspaces(directory: URL, prefix = ''): Array<string> {
	return readdirSync(directory, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !SKIPPED_DIRECTORY.test(entry.name))
		.flatMap((entry) => {
			const path = `${prefix}${entry.name}`;
			const workspace = new URL(`${entry.name}/`, directory);

			return existsSync(new URL('package.json', workspace))
				? [path]
				: listWorkspaces(workspace, `${path}/`);
		});
}

/**
 * Finds the root of the repository that holds a directory, which is the directory of
 * `pnpm-workspace.yaml`.
 *
 * @param directory File URL of the directory, with a trailing slash
 * @returns File URL of the root with a trailing slash, or `undefined` outside a
 *   repository
 */
export function findRepositoryRoot(directory: URL): URL | undefined {
	if (existsSync(new URL('pnpm-workspace.yaml', directory))) {
		return directory;
	}

	const parent = new URL('..', directory);
	return parent.href === directory.href ? undefined : findRepositoryRoot(parent);
}
