import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

import { describe, expectTypeOf, it } from 'vite-plus/test';

import { task } from '#/vite-plus/index.ts';
import type { DependsOn, Task } from '#/vite-plus/tasks.ts';

const INPUT_WITHOUT_TOOL_CACHES = [
	{
		auto: true,
	},
	'!**/*.tsbuildinfo',
	'!node_modules/.astro/**',
	'!node_modules/.mf/**',
	{
		base: 'workspace',
		pattern: '!node_modules/.cache/**',
	},
];

const WORKSPACE_BUILDS = {
	from: ['dependencies', 'devDependencies'],
	task: 'task:build',
} satisfies DependsOn[number];

async function createWorkspaceWithWorker(): Promise<{ configUrl: string }> {
	const root = pathToFileURL(`${await mkdtemp(`${tmpdir()}/watch-paths-`)}/`);
	const manifests = [
		{
			dependencies: ['base', 'utils'],
			folder: 'workers/api',
		},
		{
			dependencies: [],
			folder: 'packages/base',
		},
		{
			dependencies: [],
			folder: 'packages/unused',
		},
		{
			dependencies: ['base'],
			folder: 'packages/utils',
		},
	];

	await writeFile(new URL('pnpm-workspace.yaml', root), '');
	await Promise.all(
		manifests.map(async ({ dependencies, folder }) => {
			const modules = new URL(`${folder}/node_modules/`, root);
			await mkdir(modules, {
				recursive: true,
			});
			await writeFile(
				new URL(`${folder}/package.json`, root),
				JSON.stringify({
					dependencies: Object.fromEntries([
						['zod', 'catalog:utils'],
						...dependencies.map((name) => [name, 'workspace:']),
					]),
				}),
			);
			await Promise.all(
				dependencies.map(async (name) =>
					symlink(`../../../packages/${name}`, new URL(name, modules)),
				),
			);
		}),
	);

	return {
		configUrl: new URL('workers/api/vite.config.ts', root).href,
	};
}

describe('task.astro', () => {
	it('builds after workspace dependencies, keyed on preview builds and ignoring generated files', ({
		expect,
	}) => {
		expect(task.astro('build')).toEqual({
			cache: {
				env: ['CLOUDFLARE_PREVIEW_BUILD'],
				input: [
					...INPUT_WITHOUT_TOOL_CACHES,
					'!.astro/**',
					'!.cloudflare/**',
					'!dist/**',
				],
			},
			command: 'astro build',
			dependsOn: [WORKSPACE_BUILDS],
		});
	});

	it('checks cached, ignoring generated files', ({ expect }) => {
		expect(task.astro('check')).toEqual({
			cache: {
				input: [
					...INPUT_WITHOUT_TOOL_CACHES,
					'!.astro/**',
					'!.cloudflare/**',
					'!dist/**',
				],
			},
			command: 'astro check',
		});
	});

	it.for([
		{
			command: 'dev',
		},
		{
			command: 'preview',
		},
	] as const)('$command runs uncached', ({ command }, { expect }) => {
		expect(task.astro(command)).toEqual({
			cache: false,
			command: `astro ${command}`,
		});
	});

	it('appends extra dependencies after the defaults', ({ expect }) => {
		const options = {
			dependsOn: ['task:cf-typegen'],
		};

		expect(task.astro('build', options).dependsOn).toEqual([
			WORKSPACE_BUILDS,
			'task:cf-typegen',
		]);
		expect(task.astro('check', options).dependsOn).toEqual(['task:cf-typegen']);
	});
});

describe('task.build', () => {
	it('builds with vp after workspace dependencies', ({ expect }) => {
		const definition = task.build();

		expect(definition.command).toBe('vp build');
		expect(definition.dependsOn).toEqual([WORKSPACE_BUILDS]);
	});

	it('keys the cache on preview builds and ignores generated Cloudflare files', ({
		expect,
	}) => {
		expect(task.build().cache).toEqual({
			env: ['CLOUDFLARE_PREVIEW_BUILD'],
			input: [...INPUT_WITHOUT_TOOL_CACHES, '!.cloudflare/**'],
		});
	});

	it('appends extra dependencies after the defaults', ({ expect }) => {
		expect(
			task.build({
				dependsOn: ['task:typecheck'],
			}).dependsOn,
		).toEqual([WORKSPACE_BUILDS, 'task:typecheck']);
	});
});

describe('task.deploy', () => {
	it('deploys uncached after building and typechecking', ({ expect }) => {
		expect(task.deploy()).toEqual({
			cache: false,
			command: 'cf deploy',
			dependsOn: ['task:build', 'task:typecheck'],
		});
	});

	it('uploads a preview when asked', ({ expect }) => {
		expect(
			task.deploy({
				preview: true,
			}).command,
		).toBe('cf previews deploy');
	});
});

describe('task.dev and task.preview', () => {
	it.for([
		{
			definition: task.dev(),
			name: 'dev',
		},
		{
			definition: task.preview(),
			name: 'preview',
		},
	])(
		'$name runs uncached without building workspace dependencies',
		({ definition, name }, { expect }) => {
			expect(definition).toEqual({
				cache: false,
				command: `vp ${name}`,
			});
		},
	);

	it('passes dependencies through', ({ expect }) => {
		expect(
			task.dev({
				dependsOn: ['task:cf-typegen'],
			}).dependsOn,
		).toEqual(['task:cf-typegen']);
		expect(
			task.preview({
				dependsOn: ['task:build'],
			}).dependsOn,
		).toEqual(['task:build']);
	});
});

describe('task.pack', () => {
	it('packs cached after workspace dependencies, ignoring tool caches', ({
		expect,
	}) => {
		expect(task.pack()).toEqual({
			cache: {
				input: INPUT_WITHOUT_TOOL_CACHES,
			},
			command: 'vp pack',
			dependsOn: [WORKSPACE_BUILDS],
		});
	});

	it('watches uncached without cleaning the output', ({ expect }) => {
		expect(
			task.pack({
				watch: true,
			}),
		).toEqual({
			cache: false,
			command: 'vp pack --watch --no-clean',
			dependsOn: [WORKSPACE_BUILDS],
		});
	});
});

describe('task.script', () => {
	it('runs the file with node, uncached', ({ expect }) => {
		expect(
			task.script({
				file: 'scripts/seed.ts',
			}),
		).toEqual({
			cache: false,
			command: 'node scripts/seed.ts',
		});
	});

	it('passes dependencies through', ({ expect }) => {
		expect(
			task.script({
				dependsOn: ['task:build'],
				file: 'scripts/seed.ts',
			}).dependsOn,
		).toEqual(['task:build']);
	});
});

describe('task.setWatchPaths', () => {
	it('watches the Worker, its workspace dependencies and the root files, uncached', async ({
		expect,
	}) => {
		const { configUrl } = await createWorkspaceWithWorker();

		const settings = {
			path_includes: [
				'packages/base/*',
				'packages/utils/*',
				'workers/api/*',
				'package.json',
				'pnpm-lock.yaml',
				'pnpm-workspace.yaml',
				'tsconfig.json',
				'vite.config.ts',
			],
		};
		const body = JSON.stringify({
			previews_base_config: settings,
			production_settings: settings,
		});
		expect(
			task.setWatchPaths({
				configUrl,
			}),
		).toEqual({
			cache: false,
			command: `cf builds workers edit $(cf workers get | jq -er .id) --body '${body}'`,
		});
	});

	it('passes dependencies through', async ({ expect }) => {
		const { configUrl } = await createWorkspaceWithWorker();

		expect(
			task.setWatchPaths({
				configUrl,
				dependsOn: ['task:build'],
			}).dependsOn,
		).toEqual(['task:build']);
	});
});

describe('task.test', () => {
	it.for([
		{
			command: 'vp test run --maxWorkers=1',
			options: {},
		},
		{
			command: 'vp test run --coverage --maxWorkers=1',
			options: {
				coverage: true,
			},
		},
		{
			command: 'vp test run --maxWorkers=3',
			options: {
				maxWorkers: 3,
			},
		},
	])('$options runs $command cached', ({ command, options }, { expect }) => {
		expect(task.test(options)).toEqual({
			command,
		});
	});

	it.for([
		{
			command: 'vp test --maxWorkers=1',
			options: {
				watch: true,
			},
		},
		{
			command: 'vp test --coverage --maxWorkers=1',
			options: {
				coverage: true,
				watch: true,
			},
		},
	])('$options runs $command uncached', ({ command, options }, { expect }) => {
		expect(task.test(options)).toEqual({
			cache: false,
			command,
		});
	});

	it('passes dependencies through', ({ expect }) => {
		expect(
			task.test({
				dependsOn: ['task:build'],
			}).dependsOn,
		).toEqual(['task:build']);
	});
});

describe('task.testVisual', () => {
	it('compares screenshots uncached, after the build', ({ expect }) => {
		expect(task.testVisual()).toEqual({
			cache: false,
			command: 'playwright test',
			dependsOn: ['task:build'],
		});
	});

	it('appends extra dependencies after the build', ({ expect }) => {
		expect(
			task.testVisual({
				dependsOn: ['task:cf-typegen'],
			}).dependsOn,
		).toEqual(['task:build', 'task:cf-typegen']);
	});
});

describe('task.typecheck', () => {
	it('checks the source and test projects without building workspace dependencies', ({
		expect,
	}) => {
		expect(task.typecheck()).toEqual({
			cache: {
				input: [
					...INPUT_WITHOUT_TOOL_CACHES,
					'!.cloudflare/output/**',
					'!.cloudflare/state/**',
					'!dist/**',
				],
			},
			command: 'tsrs -b tsconfig.json __tests__/tsconfig.json --noEmit --fast',
		});
	});

	it('passes dependencies through', ({ expect }) => {
		expect(
			task.typecheck({
				dependsOn: ['task:cf-typegen'],
			}).dependsOn,
		).toEqual(['task:cf-typegen']);
	});

	it('checks each listed project', ({ expect }) => {
		expect(
			task.typecheck({
				projects: ['tsconfig.json'],
			}).command,
		).toBe('tsrs -b tsconfig.json --noEmit --fast');
	});
});

describe('task.typegen', () => {
	it('generates Worker types cached on the lockfile, ignoring other generated files', ({
		expect,
	}) => {
		expect(task.typegen()).toEqual({
			cache: {
				input: [
					...INPUT_WITHOUT_TOOL_CACHES,
					'!.cloudflare/**',
					{
						base: 'workspace',
						pattern: 'pnpm-lock.yaml',
					},
				],
				output: ['.cloudflare/types/**'],
			},
			command: 'cf workers types',
		});
	});

	it('passes dependencies through', ({ expect }) => {
		expect(
			task.typegen({
				dependsOn: ['task:build'],
			}).dependsOn,
		).toEqual(['task:build']);
	});
});

describe('task.workspace', () => {
	it.for([
		{
			command: 'vp run -r --concurrency-limit 10 task:build',
			definition: task.workspace.build(),
			name: 'build',
		},
		{
			command: 'vp run -r --parallel task:dev',
			definition: task.workspace.dev(),
			name: 'dev',
		},
		{
			command: 'vp fmt',
			definition: task.workspace.format(),
			name: 'format',
		},
		{
			command: 'vp lint --fix',
			definition: task.workspace.lint(),
			name: 'lint',
		},
		{
			command: 'vp run -r --no-bail task:set-watch-paths',
			definition: task.workspace.setWatchPaths(),
			name: 'setWatchPaths',
		},
		{
			command: 'vp run -r task:cf-typegen',
			definition: task.workspace.typegen(),
			name: 'typegen',
		},
	])('$name runs $command uncached', ({ command, definition }, { expect }) => {
		expect(definition).toEqual({
			cache: false,
			command,
		});
	});

	it('checks with vp after typechecking the workspace', ({ expect }) => {
		expect(task.workspace.check()).toEqual({
			command: 'vp check --continue-on-error',
			dependsOn: ['workspace:typecheck'],
		});
	});

	it('reports unused code with knip, cached, ignoring generated files', ({
		expect,
	}) => {
		expect(task.workspace.knip()).toEqual({
			cache: {
				input: [
					...INPUT_WITHOUT_TOOL_CACHES,
					'!**/.astro/**',
					'!**/.cloudflare/**',
				],
			},
			command: 'knip',
		});
	});

	it('typechecks every workspace, then the root config files', ({ expect }) => {
		expect(task.workspace.typecheck()).toEqual({
			command: 'vp run -r task:typecheck && tsrs -b tsconfig.json --noEmit --fast',
		});
	});

	it.for([
		{
			command: 'vp run -r --parallel --ignore-depends-on --no-bail task:test',
			name: 'tests every workspace at once, each in its own process',
			options: {},
		},
		{
			command: 'vp test run --coverage',
			name: 'collects coverage in one process, for one report',
			options: {
				coverage: true,
			},
		},
	])('builds every Worker, then $name, cached', ({ command, options }, { expect }) => {
		expect(task.workspace.test(options)).toEqual({
			command: `vp run --filter './workers/*' task:build && ${command}`,
		});
	});

	it.for([
		{
			command: 'vp test',
			options: {
				watch: true,
			},
		},
		{
			command: 'vp test --coverage',
			options: {
				coverage: true,
				watch: true,
			},
		},
	])(
		'builds every Worker, then watches with $command in one process, uncached',
		({ command, options }, { expect }) => {
			expect(task.workspace.test(options)).toEqual({
				cache: false,
				command: `vp run --filter './workers/*' task:build && ${command}`,
			});
		},
	);

	it('passes dependencies through', ({ expect }) => {
		const options = {
			dependsOn: ['workspace:build'],
		};

		expect(task.workspace.build(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.dev(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.format(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.knip(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.lint(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.test(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.typecheck(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.typegen(options).dependsOn).toEqual(['workspace:build']);
		expect(task.workspace.check(options).dependsOn).toEqual([
			'workspace:typecheck',
			'workspace:build',
		]);
	});
});

describe('task types', () => {
	it('derive `Task` from the vite-plus task object', () => {
		expectTypeOf<Task>().not.toBeAny();
		expectTypeOf<Task>().not.toBeUnknown();
		expectTypeOf<Task>().not.toBeNever();
		expectTypeOf<Extract<Task, string | Array<string>>>().toBeNever();
		expectTypeOf<Task>().toHaveProperty('command');
		expectTypeOf<{ command: string }>().toExtend<Task>();
		expectTypeOf<DependsOn>().not.toBeAny();
		expectTypeOf<['task:build']>().toExtend<DependsOn>();
	});

	it('reject unknown or mistyped options', () => {
		expectTypeOf(task.test).toBeCallableWith({
			// @ts-expect-error -- `coverag` is a typo of `coverage`.
			coverag: true,
		});
		expectTypeOf(task.build).toBeCallableWith({
			// @ts-expect-error -- Only `deploy` uploads a preview.
			preview: true,
		});
		expectTypeOf(task.deploy).toBeCallableWith({
			// @ts-expect-error -- `deploy` has no watch mode.
			watch: true,
		});
		expectTypeOf(task.typecheck).toBeCallableWith({
			// @ts-expect-error -- `projects` is a list of tsconfig paths.
			projects: 'tsconfig.json',
		});
		expectTypeOf(task.workspace.test).toBeCallableWith({
			// @ts-expect-error -- `coverag` is a typo of `coverage`.
			coverag: true,
		});
		expectTypeOf(task.workspace.test).toBeCallableWith({
			// @ts-expect-error -- Each workspace sets its own worker count.
			maxWorkers: 2,
		});
	});
});
