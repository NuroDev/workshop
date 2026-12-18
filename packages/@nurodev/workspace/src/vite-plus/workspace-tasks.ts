import { test as testWorkspace } from '#/vite-plus/tasks.ts';
import type { Task, TaskOptions } from '#/vite-plus/tasks.ts';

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
 * Checks formatting and lint with `vp check`, after `workspace:typecheck`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function check(options: TaskOptions = {}): Task {
	return {
		command: 'vp check',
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
 * Runs every test project with `vp test`, once unless `watch` is set.
 */
export const test = testWorkspace;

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
