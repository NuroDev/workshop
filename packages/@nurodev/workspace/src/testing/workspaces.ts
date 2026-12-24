import { describe, it } from 'vite-plus/test';

import type { Repository } from '#/testing/repository.ts';

/**
 * Registers the test that every workspace, a folder with a `vite.config.ts`, has tests in
 * `__tests__`.
 *
 * @param workspaces A glob of the workspace folders
 */
export async function describeWorkspaces(
	repository: Repository,
	workspaces: string,
): Promise<void> {
	const paths = await repository.find(`${workspaces}/vite.config.ts`);
	const folders = paths.map((path) => ({
		folder: path.replace(/vite\.config\.ts$/u, ''),
	}));

	describe('every workspace', () => {
		it.for(folders)('$folder has tests', async ({ folder }, { expect }) => {
			const testFiles = await repository.find(`${folder}__tests__/**/*.test.ts`);
			expect(testFiles).not.toEqual([]);
		});
	});
}
