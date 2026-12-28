import { describe, it } from 'vite-plus/test';

import type { Repository } from '#/testing/repository.ts';

const STRING_CONSTANT = /^const (?<name>\w+) = (?<value>'[^']+');$/gmu;
const SECRET_BINDING = /^\s*(?<name>\w+): bindings\.secret\(/gmu;
const WORKER_NAME = /^\t\tname: (?<value>[^,]+),$/mu;

/**
 * Reads the name that the `cloudflare.config.ts` in a folder gives its Worker, either as
 * a string or as a constant of the same file.
 *
 * @param folder The folder of the Worker, ending in `/`
 */
export async function readWorkerName(
	repository: Repository,
	folder: string,
): Promise<string | undefined> {
	const config = await repository.read(`${folder}cloudflare.config.ts`);

	const value = WORKER_NAME.exec(config)?.groups?.value;
	const constant = config
		.matchAll(STRING_CONSTANT)
		.find((match) => match.groups?.name === value);
	return (constant?.groups?.value ?? value)?.replaceAll("'", '');
}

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
 * Registers the tests that each Worker has a `cloudflare.config.ts` that names it after
 * its folder and an `.env.example` that lists exactly its secrets, and that no folder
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

		it.for(folders)(
			'$folder has the name of its Worker',
			async ({ folder }, { expect }) => {
				const name = await readWorkerName(repository, folder);
				expect(name).toBe(folder.split('/').at(-2));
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
