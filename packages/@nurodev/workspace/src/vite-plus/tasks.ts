import type { UserConfig } from 'vite-plus';

type TaskDefinition = NonNullable<NonNullable<UserConfig['run']>['tasks']>[string];
type Task = Exclude<TaskDefinition, string | Array<string>>;
export type DependsOn = NonNullable<Task['dependsOn']>;

export interface TaskOptions {
	/**
	 * Extra tasks to run first, appended to the helper's own defaults.
	 */
	dependsOn?: DependsOn;
}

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

export interface TestTaskOptions extends TaskOptions {
	/**
	 * Collect coverage.
	 */
	coverage?: boolean;
	/**
	 * Keep running and re-run on change.
	 */
	watch?: boolean;
}

export interface TypecheckTaskOptions extends TaskOptions {
	/**
	 * Tsconfig files to check. Defaults to the workspace's `tsconfig.json`.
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

/**
 * Builds an app or Worker with `vp build`, after its workspace dependencies.
 *
 * The cache is keyed on Cloudflare preview builds and ignores generated `.cloudflare`
 * files.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function build(options: TaskOptions = {}): Task {
	return {
		cache: {
			env: ['CLOUDFLARE_PREVIEW_BUILD'],
			input: [
				{
					auto: true,
				},
				'!.cloudflare/**',
			],
		},
		command: 'vp build',
		dependsOn: [...getWorkspaceBuilds(), ...(options.dependsOn ?? [])],
	};
}

/**
 * Typechecks every workspace, then checks formatting and lint with `vp check`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function check(options: TaskOptions = {}): Task {
	const task: Task = {
		command: 'vp run -r task:typecheck && vp check',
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
 * Formats every file in place with `vp fmt`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function format(options: TaskOptions = {}): Task {
	const task: Task = {
		cache: false,
		command: 'vp fmt',
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Lints and fixes what it can with `vp lint --fix`.
 *
 * @param options Extra dependencies
 * @returns The task definition
 */
export function lint(options: TaskOptions = {}): Task {
	const task: Task = {
		cache: false,
		command: 'vp lint --fix',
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
 * Runs the workspace's tests with `vp test`, once unless `watch` is set.
 *
 * @param options Coverage, watch mode and extra dependencies
 * @returns The task definition
 */
export function test(options: TestTaskOptions = {}): Task {
	const command = [
		options.watch ? 'vp test' : 'vp test run',
		...(options.coverage ? ['--coverage'] : []),
	].join(' ');

	const task: Task = {
		cache: false,
		command,
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}

/**
 * Typechecks with `tsrs -b --noEmit --fast`.
 *
 * Workspace packages export TypeScript source, so no build has to run first.
 *
 * @param options Tsconfig projects and extra dependencies
 * @returns The task definition
 */
export function typecheck(options: TypecheckTaskOptions = {}): Task {
	const projects = options.projects ?? ['tsconfig.json'];

	const task: Task = {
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
 * @param options Extra dependencies
 * @returns The task definition
 */
export function typegen(options: TaskOptions = {}): Task {
	const task: Task = {
		cache: false,
		command: 'cf workers types',
	};
	if (options.dependsOn) {
		task.dependsOn = options.dependsOn;
	}

	return task;
}
