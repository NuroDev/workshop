import { chmod, mkdir, mkdtemp, readdir, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { afterEach, describe, it, vi } from 'vite-plus/test';

import { clean } from '#/forge/clean.ts';
import { forge } from '#/forge/index.ts';

const PATTERNS = [
	'{coverage,dist,node_modules}',
	'**/*.tsbuildinfo',
	'.cloudflare/{output,types}',
] as const satisfies Array<string>;

async function createProject(files: Array<string>): Promise<URL> {
	const root = pathToFileURL(`${await mkdtemp(`${tmpdir()}/forge-`)}/`);
	await Promise.all(
		files.map(async (file) => {
			const url = pathToFileURL(`${fileURLToPath(root)}${file}`);
			await mkdir(new URL('.', url), {
				recursive: true,
			});
			await writeFile(
				url,
				file === 'pnpm-workspace.yaml' ? 'packages:\n  - workers/*\n' : '{}',
			);
		}),
	);
	return root;
}

async function createWorkspace(files: Array<string>): Promise<URL> {
	return createProject([
		'pnpm-workspace.yaml',
		'package.json',
		'workers/api/package.json',
		...files,
	]);
}

async function listFiles(root: URL): Promise<Array<string>> {
	const entries = await readdir(root, {
		recursive: true,
		withFileTypes: true,
	});
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) =>
			fileURLToPath(pathToFileURL(`${entry.parentPath}/${entry.name}`)).slice(
				fileURLToPath(root).length,
			),
		)
		.toSorted();
}

describe.concurrent('clean', () => {
	it('removes generated files from every workspace and keeps the rest', async ({
		expect,
	}) => {
		const root = await createWorkspace([
			'.env',
			'coverage/index.html',
			'node_modules/pkg/index.js',
			'tsconfig.tsbuildinfo',
			'workers/api/.cloudflare/output/index.js',
			'workers/api/.cloudflare/state/data.sqlite',
			'workers/api/.cloudflare/types/env.d.ts',
			'workers/api/dist/index.js',
			'workers/api/src/index.ts',
			'workers/api/src/tsconfig.tsbuildinfo',
		]);

		const result = await clean(root, PATTERNS, {
			dryRun: false,
		});
		expect(result.isOk()).toBe(true);

		const files = await listFiles(root);
		expect(files).toEqual([
			'.env',
			'package.json',
			'pnpm-workspace.yaml',
			'workers/api/.cloudflare/state/data.sqlite',
			'workers/api/package.json',
			'workers/api/src/index.ts',
		]);
	});

	it('lists the matched paths without deleting them in a dry run', async ({
		expect,
	}) => {
		const root = await createWorkspace([
			'tsconfig.tsbuildinfo',
			'workers/api/dist/index.js',
		]);
		const real = await realpath(root);

		const result = await clean(root, PATTERNS, {
			dryRun: true,
		});
		expect(result.isOk() && result.value).toEqual([
			`${real}/tsconfig.tsbuildinfo`,
			`${real}/workers/api/dist`,
		]);

		const files = await listFiles(root);
		expect(files).toContain('workers/api/dist/index.js');
	});

	it('cleans only a single package outside a pnpm workspace', async ({ expect }) => {
		const root = await createProject([
			'package.json',
			'dist/index.js',
			'nested/package.json',
			'nested/dist/index.js',
		]);

		const result = await clean(root, PATTERNS, {
			dryRun: false,
		});
		expect(result.isOk()).toBe(true);

		const files = await listFiles(root);
		expect(files).toEqual([
			'nested/dist/index.js',
			'nested/package.json',
			'package.json',
		]);
	});

	it.for([
		{
			name: '%2e%2e/victim#.tsbuildinfo',
		},
		{
			name: String.raw`a\..\..\victim#.tsbuildinfo`,
		},
		{
			name: 'data?.tsbuildinfo',
		},
		{
			name: 'file:/forge-missing/#.tsbuildinfo',
		},
		{
			name: 'src/#internal/tsconfig.tsbuildinfo',
		},
		{
			name: 'x:y.tsbuildinfo',
		},
	])(
		'deletes only the matched file when it is named $name',
		async ({ name }, { expect }) => {
			const kept = [
				'victim/keep.txt',
				'ws/data/keep.txt',
				'ws/package.json',
				'ws/src/index.ts',
			];
			const root = await createProject([...kept, `ws/${name}`]);
			const workspace = new URL('ws/', root);
			const matched = [`${fileURLToPath(workspace)}${name}`];

			const dryRun = await clean(workspace, PATTERNS, {
				dryRun: true,
			});
			expect(dryRun.isOk() && dryRun.value).toEqual(matched);

			const result = await clean(workspace, PATTERNS, {
				dryRun: false,
			});
			expect(result.isOk() && result.value).toEqual(matched);

			const files = await listFiles(root);
			expect(files).toEqual(kept);
		},
	);

	it('deletes what an absolute pattern matches', async ({ expect }) => {
		const root = await createProject(['package.json', 'dist/index.js']);

		const result = await clean(root, [`${fileURLToPath(root)}dist`], {
			dryRun: false,
		});
		expect(result.isOk()).toBe(true);

		const files = await listFiles(root);
		expect(files).toEqual(['package.json']);
	});

	it('returns an error outside a project', async ({ expect }) => {
		const result = await clean(
			pathToFileURL(`${tmpdir()}/forge-missing/`),
			PATTERNS,
			{
				dryRun: false,
			},
		);
		expect(result.isErr() && result.error._tag).toBe('ProjectNotFoundError');
	});

	it('returns an error when pnpm cannot list the workspaces', async ({ expect }) => {
		const root = await createWorkspace([]);
		await writeFile(new URL('pnpm-workspace.yaml', root), 'packages: [\n');

		const result = await clean(root, PATTERNS, {
			dryRun: false,
		});
		expect(result.isErr() && result.error._tag).toBe('WorkspaceListError');
	});

	it('returns an error when a generated path cannot be removed', async ({ expect }) => {
		const root = await createWorkspace(['workers/api/dist/index.js']);
		const api = new URL('workers/api/', root);
		await chmod(api, 0o555);

		const result = await clean(root, PATTERNS, {
			dryRun: false,
		});
		await chmod(api, 0o755);

		expect(result.isErr() && result.error._tag).toBe('RemoveError');
	});
});

describe('forge', () => {
	const { argv } = process;

	afterEach(() => {
		process.argv = argv;
		process.exitCode = undefined;
		vi.restoreAllMocks();
		vi.resetModules();
	});

	it('runs the command that the bin receives', async ({ expect }) => {
		const root = await createProject(['package.json', 'dist/index.js']);
		vi.spyOn(process, 'cwd').mockReturnValue(root.pathname.slice(0, -1));
		process.argv = ['node', 'forge', 'clean', 'dist'];

		await import('#/bin/forge.ts');

		expect(process.exitCode).toBeUndefined();

		const files = await listFiles(root);
		expect(files).toEqual(['package.json']);
	});

	it('exits with 1 without a command', async ({ expect }) => {
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await forge([]);

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			'Missing a command.\nRun `forge --help` for usage.\n',
		);
	});

	it('exits with 1 on an unknown command', async ({ expect }) => {
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await forge(['nope']);

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			expect.stringContaining('Command not found: nope'),
		);
	});

	it('prints an unexpected error and exits with 1', async ({ expect }) => {
		vi.doMock(import('#/forge/clean.ts'), () => ({
			clean: () => {
				throw new Error('unexpected');
			},
		}));
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		const { forge: mockedForge } = await import('#/forge/index.ts');
		await mockedForge(['clean', 'dist']);
		vi.doUnmock('#/forge/clean.ts');

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(expect.stringContaining('Error: unexpected'));
	});
});

describe('forge clean', () => {
	afterEach(() => {
		process.exitCode = undefined;
		vi.restoreAllMocks();
	});

	it('prints the error and exits with 1 outside a project', async ({ expect }) => {
		vi.spyOn(process, 'cwd').mockReturnValue(`${tmpdir()}/forge-missing`);
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await forge(['clean', 'dist']);

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			expect.stringContaining('No pnpm-workspace.yaml or package.json'),
		);
	});

	it('exits with 1 without patterns', async ({ expect }) => {
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await forge(['clean']);

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			"patterns: Positional argument 'patterns' is required\nRun `forge --help` for usage.\n",
		);
	});

	it('prints the matched paths in a dry run', async ({ expect }) => {
		const root = await createProject(['package.json', 'dist/index.js']);
		vi.spyOn(process, 'cwd').mockReturnValue(root.pathname.slice(0, -1));
		const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

		await forge(['clean', '--dry-run', 'dist']);

		expect(process.exitCode).toBeUndefined();
		expect(write).toHaveBeenCalledWith(expect.stringMatching(/\/dist\n$/u));

		const files = await listFiles(root);
		expect(files).toContain('dist/index.js');
	});

	it('rejects an unknown flag', async ({ expect }) => {
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await forge(['clean', '--force', 'dist']);

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			expect.stringContaining('Unknown option: --force'),
		);
	});
});
