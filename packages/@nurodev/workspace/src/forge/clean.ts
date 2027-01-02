import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { glob, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Result, TaggedError } from 'better-result';

/**
 * `cwd` holds neither a `pnpm-workspace.yaml` nor a `package.json`, so it is not a
 * project root.
 */
export class ProjectNotFoundError extends TaggedError('ProjectNotFoundError')<{
	message: string;
}> {}

/**
 * `pnpm ls` failed, such as on an invalid `pnpm-workspace.yaml`.
 */
export class WorkspaceListError extends TaggedError('WorkspaceListError')<{
	cause: unknown;
	message: string;
}> {}

/**
 * A matched path could not be listed or removed.
 */
export class RemoveError extends TaggedError('RemoveError')<{
	cause: unknown;
	message: string;
}> {}

async function listPnpmPackagePaths(cwd: URL): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(
			'pnpm',
			['ls', '--depth', '-1', '--parseable', '--recursive'],
			{
				cwd,
				encoding: 'utf8',
			},
			(error, stdout) => {
				if (error) {
					reject(error);
					return;
				}
				resolve(stdout);
			},
		);
	});
}

async function listPnpmWorkspaces(
	cwd: URL,
): Promise<Result<Array<URL>, WorkspaceListError>> {
	return Result.tryPromise({
		catch: (cause) =>
			new WorkspaceListError({
				cause,
				message: `Could not list the pnpm workspaces in ${cwd.href}: ${String(cause)}`,
			}),
		try: async () => {
			const stdout = await listPnpmPackagePaths(cwd);
			return stdout
				.trim()
				.split('\n')
				.map((path) => pathToFileURL(`${path}/`));
		},
	});
}

/**
 * Finds the workspaces to clean. Outside a workspace root, `pnpm ls --recursive` searches
 * every folder below `cwd`, so it only runs beside a `pnpm-workspace.yaml`.
 */
async function getWorkspaces(
	cwd: URL,
): Promise<Result<Array<URL>, ProjectNotFoundError | WorkspaceListError>> {
	if (existsSync(new URL('pnpm-workspace.yaml', cwd))) {
		return listPnpmWorkspaces(cwd);
	}

	if (existsSync(new URL('package.json', cwd))) {
		return Result.ok([cwd]);
	}

	return Result.err(
		new ProjectNotFoundError({
			message: `No pnpm-workspace.yaml or package.json in ${cwd.href}`,
		}),
	);
}

async function getMatchingPaths(
	workspace: URL,
	patterns: Array<string>,
): Promise<Array<string>> {
	const entries = await Array.fromAsync(
		glob(patterns, {
			cwd: workspace,
			exclude: ['**/node_modules/**'],
			withFileTypes: true,
		}),
	);
	// A matched name is not a URL reference. `new URL()` would read `#`, `?`, or `%2e%2e` in
	// it as syntax, and so name a different path. `pathToFileURL` escapes them.
	return entries.map(
		(entry) => pathToFileURL(`${entry.parentPath}/${entry.name}`).href,
	);
}

async function removePath(href: string): Promise<void> {
	await rm(new URL(href), {
		force: true,
		recursive: true,
	});
}

/**
 * Deletes what the glob `patterns` match in every pnpm workspace under `cwd`, or in `cwd`
 * alone when it is a single package. A pattern does not match inside `node_modules`.
 *
 * @returns The matched paths, sorted. With `dryRun`, they are listed but not deleted.
 */
export async function clean(
	cwd: URL,
	patterns: Array<string>,
	options: { dryRun: boolean },
): Promise<
	Result<Array<string>, ProjectNotFoundError | RemoveError | WorkspaceListError>
> {
	return Result.gen(async function* () {
		const workspaces = yield* Result.await(getWorkspaces(cwd));

		return Result.tryPromise({
			catch: (cause) =>
				new RemoveError({
					cause,
					message: `Could not remove the matched paths in ${cwd.href}`,
				}),
			try: async () => {
				const matches = await Promise.all(
					workspaces.map(async (workspace) =>
						getMatchingPaths(workspace, patterns),
					),
				);

				const hrefs = [...new Set(matches.flat())].toSorted();
				if (!options.dryRun) {
					await Promise.all(hrefs.map(removePath));
				}

				return hrefs.map((href) => fileURLToPath(href));
			},
		});
	});
}
