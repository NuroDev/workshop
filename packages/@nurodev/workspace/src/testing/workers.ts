import { describe, it } from 'vite-plus/test';

import { readEntries } from '#/testing/repository.ts';
import type { Repository } from '#/testing/repository.ts';

const CI_WORKFLOW = '.github/workflows/ci.yml';
const MATRIX = /^ +worker:\n(?<list>(?: +- .+\n)+)/mu;
const MATRIX_ENTRY = /- (?<name>\S+)/gu;
const SCRIPT_KINDS = [
	{
		kind: 'build',
	},
	{
		kind: 'deploy',
	},
	{
		kind: 'preview',
	},
] as const satisfies Array<{
	kind: string;
}>;

/**
 * Lists the Workers that have a root script of a kind, such as `api` for `build:api`.
 */
export async function listScriptWorkers(
	repository: Repository,
	kind: string,
): Promise<Array<string>> {
	const scripts = await readEntries(repository, 'package.json', ['scripts']);
	const prefix = `${kind}:`;

	return scripts
		.map(([name]) => name)
		.filter((name) => name.startsWith(prefix))
		.map((name) => name.slice(prefix.length))
		.toSorted();
}

/**
 * Lists the Workers in the `worker` matrix of `ci.yml`.
 */
export async function listMatrixWorkers(repository: Repository): Promise<Array<string>> {
	const workflow = await repository.read(CI_WORKFLOW);
	const list = MATRIX.exec(workflow)?.groups?.list ?? '';

	return [...list.matchAll(MATRIX_ENTRY)]
		.map((match) => String(match.groups?.name))
		.toSorted();
}

/**
 * Registers the tests that each Worker has a `cloudflare.config.ts` and a `README.md`,
 * that the root scripts and the `worker` matrix of `ci.yml` name exactly the Workers, and
 * that no folder holds a Wrangler config.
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

	const names = folders
		.map(({ folder }) => String(folder.split('/').at(-2)))
		.toSorted();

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

		it.for(folders)('$folder has a `README.md`', async ({ folder }, { expect }) => {
			const readme = `${folder}README.md`;
			const readmes = await repository.find(readme);
			expect(readmes).toEqual([readme]);
		});

		it.for(SCRIPT_KINDS)(
			'has a root `$kind:<name>` script, and no other folder does',
			async ({ kind }, { expect }) => {
				const workersWithScript = await listScriptWorkers(repository, kind);
				expect(workersWithScript).toEqual(names);
			},
		);

		it('is in the `worker` matrix of `ci.yml`, and no other folder is', async ({
			expect,
		}) => {
			const matrixWorkers = await listMatrixWorkers(repository);
			expect(matrixWorkers).toEqual(names);
		});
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
