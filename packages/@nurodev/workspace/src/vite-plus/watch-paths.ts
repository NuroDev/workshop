import { existsSync, readFileSync, realpathSync } from 'node:fs';

const ROOT_PATHS = [
	'package.json',
	'pnpm-lock.yaml',
	'pnpm-workspace.yaml',
	'tsconfig.json',
	'vite.config.ts',
] as const satisfies Array<string>;
const WORKSPACE_DEPENDENCY = /"(?<name>[^"]+)":\s*"workspace:/gu;

function findRoot(folder: string): string {
	return existsSync(`${folder}/pnpm-workspace.yaml`)
		? folder
		: findRoot(folder.slice(0, folder.lastIndexOf('/')));
}

function collectFolders(folder: string, folders = new Set<string>()): Set<string> {
	if (folders.has(folder)) return folders;
	folders.add(folder);

	const manifest = readFileSync(`${folder}/package.json`, 'utf8');
	for (const match of manifest.matchAll(WORKSPACE_DEPENDENCY)) {
		collectFolders(
			realpathSync(`${folder}/node_modules/${match.groups?.name}`),
			folders,
		);
	}

	return folders;
}

/**
 * Lists the build watch paths of a Worker, relative to the root of its pnpm workspace:
 * its folder, the folder of every workspace package that it depends on, directly or not,
 * and the root files that every build reads.
 */
export function listWatchPaths(folder: string): Array<string> {
	const worker = realpathSync(folder);
	const root = findRoot(worker);
	const folders = [...collectFolders(worker)].map(
		(path) => `${path.slice(root.length + 1)}/*`,
	);
	return [...folders.toSorted(), ...ROOT_PATHS];
}
