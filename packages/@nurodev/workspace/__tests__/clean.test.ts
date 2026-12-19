import { chmod, mkdir, mkdtemp, readdir, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

import { afterEach, describe, it, vi } from 'vite-plus/test';

import { clean } from '#/clean.ts';

const PATTERNS = [
	'{coverage,dist,node_modules}',
	'**/*.tsbuildinfo',
	'.cloudflare/{output,types}',
] as const satisfies Array<string>;

async function createWorkspace(files: Array<string>): Promise<URL> {
	const root = pathToFileURL(`${await mkdtemp(`${tmpdir()}/nuclean-`)}/`);
	await Promise.all(
		['pnpm-workspace.yaml', 'package.json', 'workers/api/package.json', ...files].map(
			async (file) => {
				const url = new URL(file, root);
				await mkdir(new URL('.', url), { recursive: true });
				await writeFile(
					url,
					file === 'pnpm-workspace.yaml' ? 'packages:\n  - workers/*\n' : '{}',
				);
			},
		),
	);
	return root;
}

async function listFiles(root: URL): Promise<Array<string>> {
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) =>
			new URL(entry.name, pathToFileURL(`${entry.parentPath}/`)).href.slice(
				root.href.length,
			),
		)
		.toSorted();
}

describe('clean', () => {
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

		const result = await clean(root, PATTERNS, { dryRun: false });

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

		const result = await clean(root, PATTERNS, { dryRun: true });

		expect(result.isOk() && result.value).toEqual([
			`${real}/tsconfig.tsbuildinfo`,
			`${real}/workers/api/dist`,
		]);

		const files = await listFiles(root);
		expect(files).toContain('workers/api/dist/index.js');
	});

	it('cleans only a single package outside a pnpm workspace', async ({ expect }) => {
		const root = pathToFileURL(`${await mkdtemp(`${tmpdir()}/nuclean-`)}/`);
		await Promise.all(
			[
				'package.json',
				'dist/index.js',
				'nested/package.json',
				'nested/dist/index.js',
			].map(async (file) => {
				const url = new URL(file, root);
				await mkdir(new URL('.', url), { recursive: true });
				await writeFile(url, '{}');
			}),
		);

		const result = await clean(root, PATTERNS, { dryRun: false });

		expect(result.isOk()).toBe(true);

		const files = await listFiles(root);
		expect(files).toEqual([
			'nested/dist/index.js',
			'nested/package.json',
			'package.json',
		]);
	});

	it('returns an error outside a project', async ({ expect }) => {
		const result = await clean(
			pathToFileURL(`${tmpdir()}/nuclean-missing/`),
			PATTERNS,
			{ dryRun: false },
		);

		expect(result.isErr() && result.error._tag).toBe('ProjectNotFoundError');
	});

	it('returns an error when pnpm cannot list the workspaces', async ({ expect }) => {
		const root = await createWorkspace([]);
		await writeFile(new URL('pnpm-workspace.yaml', root), 'packages: [\n');

		const result = await clean(root, PATTERNS, { dryRun: false });

		expect(result.isErr() && result.error._tag).toBe('WorkspaceListError');
	});

	it('returns an error when a generated path cannot be removed', async ({ expect }) => {
		const root = await createWorkspace(['workers/api/dist/index.js']);
		const api = new URL('workers/api/', root);
		await chmod(api, 0o555);

		const result = await clean(root, PATTERNS, { dryRun: false });
		await chmod(api, 0o755);

		expect(result.isErr() && result.error._tag).toBe('RemoveError');
	});
});

describe('nuclean', () => {
	const { argv } = process;

	afterEach(() => {
		process.argv = argv;
		process.exitCode = undefined;
		vi.restoreAllMocks();
		vi.resetModules();
	});

	it('cleans the workspace it runs in', async ({ expect }) => {
		const root = await createWorkspace(['workers/api/dist/index.js']);
		vi.spyOn(process, 'cwd').mockReturnValue(root.pathname.slice(0, -1));
		process.argv = ['node', 'nuclean', 'dist'];

		await import('#/bin/nuclean.ts');

		expect(process.exitCode).toBeUndefined();

		const files = await listFiles(root);
		expect(files).toEqual([
			'package.json',
			'pnpm-workspace.yaml',
			'workers/api/package.json',
		]);
	});

	it('prints the error and exits with 1 outside a project', async ({ expect }) => {
		vi.spyOn(process, 'cwd').mockReturnValue(`${tmpdir()}/nuclean-missing`);
		process.argv = ['node', 'nuclean', 'dist'];
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await import('#/bin/nuclean.ts');

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			expect.stringContaining('No pnpm-workspace.yaml or package.json'),
		);
	});

	it('exits with 1 without patterns', async ({ expect }) => {
		process.argv = ['node', 'nuclean'];
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await import('#/bin/nuclean.ts');

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			"patterns: Positional argument 'patterns' is required\nRun `nuclean --help` for usage.\n",
		);
	});

	it('prints the matched paths in a dry run', async ({ expect }) => {
		const root = await createWorkspace(['workers/api/dist/index.js']);
		vi.spyOn(process, 'cwd').mockReturnValue(root.pathname.slice(0, -1));
		process.argv = ['node', 'nuclean', '--dry-run', 'dist'];
		const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

		await import('#/bin/nuclean.ts');

		expect(process.exitCode).toBeUndefined();
		expect(write).toHaveBeenCalledWith(
			expect.stringMatching(/\/workers\/api\/dist\n$/u),
		);

		const files = await listFiles(root);
		expect(files).toContain('workers/api/dist/index.js');
	});

	it('rejects an unknown flag', async ({ expect }) => {
		process.argv = ['node', 'nuclean', '--force', 'dist'];
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await import('#/bin/nuclean.ts');

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(
			expect.stringContaining('Unknown option: --force'),
		);
	});

	it('prints an unexpected error and exits with 1', async ({ expect }) => {
		vi.doMock(import('#/clean.ts'), () => ({
			clean: () => {
				throw new Error('unexpected');
			},
		}));
		process.argv = ['node', 'nuclean', 'dist'];
		const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

		await import('#/bin/nuclean.ts');
		vi.doUnmock('#/clean.ts');

		expect(process.exitCode).toBe(1);
		expect(write).toHaveBeenCalledWith(expect.stringContaining('Error: unexpected'));
	});
});
