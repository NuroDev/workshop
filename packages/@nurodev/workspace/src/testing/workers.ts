import { describe, it } from 'vite-plus/test';

import type { Repository } from '#/testing/repository.ts';

/**
 * Registers the tests that each Worker has a `cloudflare.config.ts`, and that no folder
 * holds a Wrangler config.
 *
 * @param workers A glob of the Worker folders
 */
export async function describeWorkers(
	repository: Repository,
	workers: string,
): Promise<void> {
	const paths = await repository.find(`${workers}/vite.config.ts`);
	const folders = paths.map((path) => ({
		folder: path.replace(/vite\.config\.ts$/u, ''),
	}));

	describe('every Worker', () => {
		it('is found', ({ expect }) => {
			expect(folders).not.toEqual([]);
		});

		it.for(folders)(
			'$folder has a `cloudflare.config.ts`',
			async ({ folder }, { expect }) => {
				const config = `${folder}cloudflare.config.ts`;
				const configs = await repository.find(config);
				expect(configs).toEqual([config]);
			},
		);
	});

	describe('no folder', () => {
		it('holds a Wrangler config', async ({ expect }) => {
			const wranglerConfigs = await repository.find(
				'**/wrangler.{json,jsonc,toml}',
			);
			expect(wranglerConfigs).toEqual([]);
		});
	});
}
