import { INPUT_WITHOUT_TOOL_CACHES } from '#/vite-plus/cache-input.ts';
import type { Task, TaskOptions, TestTaskOptions } from '#/vite-plus/tasks.ts';

/**
 * The test options of the whole repository. Each workspace sets its own worker count, on
 * its `task:test`.
 */
export type WorkspaceTestTaskOptions = Omit<TestTaskOptions, 'maxWorkers'>;

function getTestCommand(options: WorkspaceTestTaskOptions): string {
	if (options.watch) return options.coverage ? 'vp test --coverage' : 'vp test';
	if (options.coverage) return 'vp test run --coverage';

	// The Workers are already built, and no test waits for the tests of another workspace,
	// so the run ignores every dependency.
	return 'vp run -r --parallel --ignore-depends-on --no-bail task:test';
}

function withDependsOn(task: Task, options: TaskOptions): Task {
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Runs `task:build` in every workspace.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function build(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			cache: false,
			command: 'vp run -r --concurrency-limit 10 task:build',
		},
		options,
	);
}

/**
 * Checks formatting and lint with `vp check`, running every check even when one fails,
 * after `workspace:typecheck`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function check(options: TaskOptions = {}): Task {
	return {
		command: 'vp check --continue-on-error',
		dependsOn: ['workspace:typecheck', ...(options.dependsOn ?? [])],
	};
}

/**
 * Runs `task:dev` in every workspace at once.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function dev(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			cache: false,
			command: 'vp run -r --parallel task:dev',
		},
		options,
	);
}

/**
 * Formats every file in place with `vp fmt`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function format(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			cache: false,
			command: 'vp fmt',
		},
		options,
	);
}

/**
 * Reports unused files, exports and dependencies across the workspaces with `knip`, which
 * the repository installs and configures.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function knip(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			cache: {
				// Knip skips the files that Git ignores, and other tasks write these folders
				// while it runs.
				input: [
					...INPUT_WITHOUT_TOOL_CACHES,
					'!**/.astro/**',
					'!**/.cloudflare/**',
				],
			},
			command: 'knip',
		},
		options,
	);
}

/**
 * Lints and fixes what it can with `vp lint --fix`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function lint(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			cache: false,
			command: 'vp lint --fix',
		},
		options,
	);
}

/**
 * Runs `task:set-watch-paths` in every Worker, even when one fails.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function setWatchPaths(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			cache: false,
			command: 'vp run -r --no-bail task:set-watch-paths',
		},
		options,
	);
}

/**
 * Builds every Worker, then runs `task:test` in every workspace at once, each in its own
 * process, even when one fails.
 *
 * With `coverage` or `watch` set, one `vp test` process runs every test project instead,
 * because one coverage report and one watcher each need a single process.
 *
 * @param options Coverage, watch mode and extra dependencies
 * @returns The task definition
 */
export function test(options: WorkspaceTestTaskOptions = {}): Task {
	const command = `vp run --concurrency-limit 10 --filter './workers/*' task:build && ${getTestCommand(options)}`;

	return withDependsOn(
		options.watch
			? {
					cache: false,
					command,
				}
			: {
					command,
				},
		options,
	);
}

/**
 * Runs `task:typecheck` in every workspace, then typechecks the config files of the
 * repository root.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function typecheck(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			command: 'vp run -r task:typecheck && tsrs -b tsconfig.json --noEmit --fast',
		},
		options,
	);
}

/**
 * Runs `task:cf-typegen` in every Worker.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function typegen(options: TaskOptions = {}): Task {
	return withDependsOn(
		{
			cache: false,
			command: 'vp run -r task:cf-typegen',
		},
		options,
	);
}
