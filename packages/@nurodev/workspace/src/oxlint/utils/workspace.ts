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
