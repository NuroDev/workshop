import { glob, readFile } from 'node:fs/promises';

export type Entries = Array<[string, unknown]>;

export interface Repository {
	find: (pattern: string) => Promise<Array<string>>;
	read: (path: string) => Promise<string>;
}

/**
 * Lists the entries of an object, or none for any other value.
 */
export function listEntries(value: unknown): Entries {
	return typeof value === 'object' && value !== null ? Object.entries(value) : [];
}

/**
 * Reads a JSON file of the repository, and lists the entries at the nested `keys`.
 *
 * @param keys The path of keys to the object to list, or none for the whole file
 */
export async function readEntries(
	repository: Repository,
	path: string,
	keys: Array<string> = [],
): Promise<Entries> {
	// oxlint-disable-next-line nurodev/result/no-unsafe-json-parse -- A malformed file fails the test that reads it, which is the report we want.
	let value: unknown = JSON.parse(await repository.read(path));
	for (const key of keys) {
		value = listEntries(value).find(([name]) => name === key)?.[1];
	}

	return listEntries(value);
}

/**
 * Opens a repository. `find` skips `dist` and `node_modules`, and sorts what it finds.
 *
 * @param root The repository root, ending in `/`
 */
export function openRepository(root: URL): Repository {
	async function find(pattern: string): Promise<Array<string>> {
		const paths = await Array.fromAsync(
			glob(pattern, {
				cwd: root,
				exclude: ['**/dist/**', '**/node_modules/**'],
			}),
		);

		return paths.toSorted();
	}

	async function read(path: string): Promise<string> {
		return readFile(new URL(path, root), 'utf8');
	}

	return {
		find,
		read,
	};
}
