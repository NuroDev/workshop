import { describe, it } from 'vite-plus/test';

import type { Repository } from '#/testing/repository.ts';

const SECRET_BINDING = /^\s*(?<name>\w+): bindings\.secret\(/gmu;

async function readSecretLists(
	repository: Repository,
	folder: string,
): Promise<{ listed: Array<string>; secrets: Array<string> }> {
	const config = await repository.read(`${folder}cloudflare.config.ts`);
	const example = await repository.read(`${folder}.env.example`);

	const secrets = config
		.matchAll(SECRET_BINDING)
		.map((match) => `${match.groups?.name}="000"`);
	const listed = example
		.split('\n')
		.filter((line) => line !== '' && !line.startsWith('#'));

	return {
		listed: listed.toSorted(),
		secrets: [...secrets].toSorted(),
	};
}

/**
 * Registers the tests that each Worker has a `cloudflare.config.ts` and an `.env.example`
 * that lists exactly its secrets, and that no folder holds a Wrangler config.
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

		it.for(folders)(
			'$folder lists exactly its secrets in `.env.example`, each set to `"000"`',
			async ({ folder }, { expect }) => {
				const { listed, secrets } = await readSecretLists(repository, folder);
				expect(listed).toEqual(secrets);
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
