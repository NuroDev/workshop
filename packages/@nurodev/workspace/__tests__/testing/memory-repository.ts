import type { Repository } from '#/testing/repository.ts';

/**
 * Creates a repository that holds the given files in memory. Its `find` matches only an
 * exact path.
 */
export function createMemoryRepository(files: Record<string, string>): Repository {
	const contents = new Map(Object.entries(files));

	return {
		find: async (pattern) => (contents.has(pattern) ? [pattern] : []),
		read: async (path) => contents.get(path) ?? '',
	};
}
