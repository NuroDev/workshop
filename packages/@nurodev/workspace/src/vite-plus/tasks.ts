import { fileURLToPath } from 'node:url';

import type { UserConfig } from 'vite-plus';

import { INPUT_WITHOUT_TOOL_CACHES } from '#/vite-plus/cache-input.ts';
import type { TaskInput } from '#/vite-plus/cache-input.ts';
import { listWatchPaths } from '#/vite-plus/watch-paths.ts';

type TaskDefinition = NonNullable<NonNullable<UserConfig['run']>['tasks']>[string];
export type Task = Exclude<TaskDefinition, string | Array<string>>;
export type DependsOn = NonNullable<Task['dependsOn']>;

export interface TaskOptions {
	/**
	 * Extra tasks to run first, appended to the helper's own defaults.
	 */
	dependsOn?: DependsOn;
}

export type AstroCommand = 'build' | 'check' | 'dev' | 'preview';

export interface DeployTaskOptions extends TaskOptions {
	/**
	 * Upload a Cloudflare preview instead of deploying to production.
	 */
	preview?: boolean;
}

export interface PackTaskOptions extends TaskOptions {
	/**
	 * Rebuild on change, without cleaning the output other workspaces import.
	 */
	watch?: boolean;
}

export interface ScriptTaskOptions extends TaskOptions {
	/**
	 * The path of the script, relative to the workspace.
	 */
	file: string;
}

export interface SetWatchPathsTaskOptions extends TaskOptions {
	/**
	 * The `import.meta.url` of the Worker's `vite.config.ts`. A config also loads from
	 * the repository root, so the helper cannot tell which Worker calls it.
	 */
	configUrl: string;
}

export interface TestTaskOptions extends TaskOptions {
	/**
	 * Collect coverage.
	 */
	coverage?: boolean;
	/**
	 * The most workers that run test files at once. Defaults to 1, because every worker
	 * loads the module graph again. Raise it only where the tests take longer to run than
	 * their modules take to load.
	 */
	maxWorkers?: number;
	/**
	 * Keep running and re-run on change.
	 */
	watch?: boolean;
}

export interface TypecheckTaskOptions extends TaskOptions {
	/**
	 * Tsconfig files to check. Defaults to the workspace's `tsconfig.json` and
	 * `__tests__/tsconfig.json`.
	 */
	projects?: Array<string>;
}

function getWorkspaceBuilds(): DependsOn {
	return [
		{
			from: ['dependencies', 'devDependencies'],
			task: 'task:build',
		},
	];
}

const INPUT_WITHOUT_GENERATED_FILES = [
	...INPUT_WITHOUT_TOOL_CACHES,
	'!.astro/**',
	'!.cloudflare/**',
	'!dist/**',
] satisfies TaskInput;

const INPUT_WITH_GENERATED_TYPES = [
	...INPUT_WITHOUT_TOOL_CACHES,
	'!.cloudflare/output/**',
	'!.cloudflare/state/**',
	'!dist/**',
] satisfies TaskInput;

const ASTRO_TASKS = {
	build: {
		cache: {
			env: ['CLOUDFLARE_PREVIEW_BUILD'],
			input: INPUT_WITHOUT_GENERATED_FILES,
		},
		command: 'astro build',
	},
	check: {
		cache: {
			input: INPUT_WITHOUT_GENERATED_FILES,
		},
		command: 'astro check',
	},
	dev: {
		cache: false,
		command: 'astro dev',
	},
	preview: {
		cache: false,
		command: 'astro preview',
	},
} satisfies Record<AstroCommand, Task>;

/**
 * Runs an Astro CLI command. `build` does not build the workspace dependencies first. If
 * one exports built files instead of source, pass its `task:build` in `dependsOn`.
 *
 * @param command The Astro command
 * @param options Extra dependencies
 * @returns The task definition
 */
export function astro(command: AstroCommand, options: TaskOptions = {}): Task {
	const task: Task = {
		...ASTRO_TASKS[command],
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Builds an app or Worker with `vp build`. It does not build the workspace dependencies
 * first. If one exports built files instead of source, pass its `task:build` in
 * `dependsOn`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function build(options: TaskOptions = {}): Task {
	const task: Task = {
		cache: {
			env: ['CLOUDFLARE_PREVIEW_BUILD'],
			input: [...INPUT_WITHOUT_TOOL_CACHES, '!.cloudflare/**'],
		},
		command: 'vp build',
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Deploys a Worker with the `cf` CLI, after building and typechecking it.
 *
 * @param options Preview mode and extra dependencies
 * @returns The task definition
 */
export function deploy(options: DeployTaskOptions = {}): Task {
	return {
		cache: false,
		command: options.preview ? 'cf previews deploy' : 'cf deploy',
		dependsOn: ['task:build', 'task:typecheck', ...(options.dependsOn ?? [])],
	};
}

/**
 * Runs the `vp dev` server.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function dev(options: TaskOptions = {}): Task {
	const task: Task = {
		cache: false,
		command: 'vp dev',
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Builds a library with `vp pack`, after its workspace dependencies.
 *
 * @param options Watch mode and extra dependencies
 * @returns The task definition
 */
export function pack(options: PackTaskOptions = {}): Task {
	const dependsOn = [...getWorkspaceBuilds(), ...(options.dependsOn ?? [])];
	if (options.watch) {
		return {
			cache: false,
			command: 'vp pack --watch --no-clean',
			dependsOn,
		};
	}

	return {
		cache: {
			input: INPUT_WITHOUT_TOOL_CACHES,
		},
		command: 'vp pack',
		dependsOn,
	};
}

/**
 * Serves the production build with `vp preview`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function preview(options: TaskOptions = {}): Task {
	const task: Task = {
		cache: false,
		command: 'vp preview',
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Runs a script of the workspace with `node`.
 *
 * @param options The path of the script and extra dependencies
 * @returns The task definition
 */
export function script(options: ScriptTaskOptions): Task {
	const task: Task = {
		cache: false,
		command: `node ${options.file}`,
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Sets the Cloudflare build watch paths of a Worker, from its workspace dependencies, for
 * production and for new Previews.
 *
 * @param options The URL of the config and extra dependencies
 * @returns The task definition
 */
export function setWatchPaths(options: SetWatchPathsTaskOptions): Task {
	const folder = fileURLToPath(options.configUrl).replace(/\/[^/]+$/u, '');

	const settings = {
		path_includes: listWatchPaths(folder),
	};
	const body = JSON.stringify({
		previews_base_config: settings,
		production_settings: settings,
	});

	const task: Task = {
		cache: false,
		// The Builds API takes the tag of a Worker, not its name. Without an argument,
		// `cf workers get` gets the Worker that `cloudflare.config.ts` names.
		command: `cf builds workers edit $(cf workers get | jq -er .id) --body '${body}'`,
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Runs the workspace's tests with `vp test`, once unless `watch` is set.
 *
 * @param options Coverage, worker count, watch mode and extra dependencies
 * @returns The task definition
 */
export function test(options: TestTaskOptions = {}): Task {
	const command = [
		options.watch ? 'vp test' : 'vp test run',
		...(options.coverage ? ['--coverage'] : []),
		`--maxWorkers=${options.maxWorkers ?? 1}`,
	].join(' ');

	const task: Task = options.watch
		? {
				cache: false,
				command,
			}
		: {
				command,
			};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Compares screenshots of the built site with the committed ones, with `playwright test`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function testVisual(options: TaskOptions = {}): Task {
	return {
		cache: false,
		command: 'playwright test',
		dependsOn: ['task:build', ...(options.dependsOn ?? [])],
	};
}

/**
 * Typechecks with `tsrs -b --noEmit --fast`.
 *
 * @param options Tsconfig projects and extra dependencies
 * @returns The task definition
 */
export function typecheck(options: TypecheckTaskOptions = {}): Task {
	const projects = options.projects ?? ['tsconfig.json', '__tests__/tsconfig.json'];

	const task: Task = {
		cache: {
			input: INPUT_WITH_GENERATED_TYPES,
		},
		command: ['tsrs -b', ...projects, '--noEmit --fast'].join(' '),
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Regenerates Worker binding types with the `cf` CLI.
 *
 * The cache ignores generated `.cloudflare` files and restores `.cloudflare/types` on a
 * hit. It is also keyed on the lockfile, because the generated runtime types come from
 * the installed workerd version.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function typegen(options: TaskOptions = {}): Task {
	const task: Task = {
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
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}
