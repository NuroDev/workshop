import type {
	File,
	Suite,
	Task,
	TaskEventPack,
	TaskResultPack,
	Test,
} from '@vitest/runner';
import { calculateSuiteHash, createFileTask } from '@vitest/runner/utils';
import { Result } from 'better-result';
import type {
	PoolOptions,
	PoolRunnerInitializer,
	PoolWorker,
	WorkerRequest,
	WorkerResponse,
} from 'vitest/node';

import { type HarnessNode, runTestFileInWorkerd } from './run-in-workerd';

/**
 * A birpc request frame. Vitest creates the RPC channel and pipes it through
 * `PoolWorker.send` / the worker's `message` events, so the pool can call
 * `RuntimeRPC` methods by emitting frames of this shape. The wire format is
 * internal to Vitest, hence the local types.
 */
interface RpcRequest {
	a: Array<unknown>;
	i: string;
	m: string;
	t: 'q';
}

interface RpcResponse {
	e?: unknown;
	i: string;
	r?: unknown;
	t: 's';
}

type Listener = (arg: never) => void;

export interface NanoflareTestOptions {
	/** Workers compatibility flags for the test worker. */
	compatibilityFlags?: Array<string>;
}

/** Name Vitest knows this pool by. Must not collide with a built-in. */
const POOL_NAME = 'nanoflare';

/**
 * Rebuilds `@vitest/runner` tasks from the harness's serialisable tree.
 *
 * `id` is left blank here: ids are positional and derived from the parent, so
 * `calculateSuiteHash` assigns them once the whole tree exists.
 */
function buildTasks(
	nodes: Array<HarnessNode>,
	file: File,
	parent: File | Suite,
): Array<Task> {
	return nodes.map((node): Task => {
		if (node.type === 'test') {
			const test = {
				annotations: [],
				artifacts: [],
				context: {},
				file,
				id: '',
				meta: {},
				mode: 'run',
				name: node.name,
				result: {
					errors:
						node.error === undefined
							? undefined
							: [{ message: node.error, name: 'Error', stack: node.error }],
					state: node.state,
				},
				// Reporters build the displayed name by walking `suite`, so
				// without this the enclosing `describe` is dropped.
				suite: parent,
				timeout: 0,
				type: 'test',
			} as unknown as Test;
			return test;
		}
		const suite = {
			file,
			id: '',
			meta: {},
			mode: 'run',
			name: node.name,
			suite: parent,
			tasks: [],
			type: 'suite',
		} as unknown as Suite;
		suite.tasks = buildTasks(node.tasks ?? [], file, suite);
		return suite;
	});
}

/** True when any test in the tree failed. */
function hasFailure(nodes: Array<HarnessNode>): boolean {
	return nodes.some((node) =>
		node.type === 'test' ? node.state === 'fail' : hasFailure(node.tasks ?? []),
	);
}

/**
 * Walks a built tree emitting the packs and events Vitest's reporters expect,
 * mirroring Vitest's own `convertTasksToEvents`.
 */
function collectUpdates(
	tasks: Array<Task>,
	packs: Array<TaskResultPack>,
	events: Array<TaskEventPack>,
): void {
	for (const task of tasks) {
		if (task.type === 'test') {
			events.push([task.id, 'test-prepare', undefined]);
			packs.push([task.id, task.result, task.meta]);
			events.push([task.id, 'test-finished', undefined]);
		} else {
			events.push([task.id, 'suite-prepare', undefined]);
			collectUpdates(task.tasks, packs, events);
			events.push([task.id, 'suite-finished', undefined]);
		}
	}
}

function createPoolWorker(
	poolOptions: PoolOptions,
	options: NanoflareTestOptions,
): PoolWorker {
	const listeners = new Map<string, Set<Listener>>();
	const pending = new Map<string, (response: RpcResponse) => void>();
	let nextId = 0;

	function emit(event: string, arg: unknown): void {
		for (const listener of listeners.get(event) ?? [])
			(listener as (a: unknown) => void)(arg);
	}

	function respond(response: WorkerResponse): void {
		emit('message', response);
	}

	/** Calls a `RuntimeRPC` method on Vitest and waits for its acknowledgement. */
	function rpc(method: string, args: Array<unknown>): Promise<void> {
		nextId += 1;
		const id = `nanoflare-${nextId}`;
		return new Promise((resolve, reject) => {
			pending.set(id, (response) => {
				pending.delete(id);
				if (response.e === undefined) resolve();
				else reject(response.e);
			});
			emit('message', { a: args, i: id, m: method, t: 'q' } satisfies RpcRequest);
		});
	}

	async function runFile(filepath: string): Promise<void> {
		const { config } = poolOptions.project;
		const outcome = await runTestFileInWorkerd({
			compatibilityFlags: options.compatibilityFlags,
			cwd: config.root,
			entry: filepath,
		});

		// Ids must come from the runner's own helpers: Vitest recomputes the
		// same hash to find the module, and a mismatch makes it invisible to
		// both the summary and the exit code.
		const file = createFileTask(filepath, config.root, config.name, POOL_NAME);
		if (Result.isError(outcome)) {
			file.result = {
				errors: [{ message: outcome.error.message, name: 'TestRunError' }],
				state: 'fail',
			};
		} else if (outcome.value.error !== undefined) {
			// The file never collected, so report the load failure rather than
			// an empty, passing module.
			file.result = {
				errors: [{ message: outcome.value.error, name: 'Error' }],
				state: 'fail',
			};
		} else {
			file.tasks = buildTasks(outcome.value.tasks, file, file);
			// Without a file result the module is not counted in `Test Files`.
			file.result = { state: hasFailure(outcome.value.tasks) ? 'fail' : 'pass' };
		}
		calculateSuiteHash(file);

		// Register the module before reporting results: Vitest asserts that
		// every event id is known and throws otherwise.
		await rpc('onCollected', [[file]]);

		const packs: Array<TaskResultPack> = [];
		const events: Array<TaskEventPack> = [];
		events.push([file.id, 'suite-prepare', undefined]);
		collectUpdates(file.tasks, packs, events);
		packs.push([file.id, file.result, file.meta]);
		events.push([file.id, 'suite-finished', undefined]);
		await rpc('onTaskUpdate', [packs, events]);
	}

	return {
		deserialize: (data: unknown) => data,
		name: POOL_NAME,
		off(event: string, callback: Listener) {
			listeners.get(event)?.delete(callback);
		},
		on(event: string, callback: Listener) {
			const set = listeners.get(event) ?? new Set<Listener>();
			set.add(callback);
			listeners.set(event, set);
		},
		send(message: WorkerRequest) {
			// Vitest also routes raw birpc frames through `send`, so the
			// declared type is narrower than what actually arrives.
			const frame = message as unknown as Record<string, unknown>;
			if (frame.__vitest_worker_request__ !== true) {
				if (frame.t === 's') {
					pending.get(frame.i as string)?.(frame as unknown as RpcResponse);
				}
				return;
			}
			if (message.type === 'start') {
				respond({ __vitest_worker_response__: true, type: 'started' });
				return;
			}
			if (message.type === 'stop') {
				respond({ __vitest_worker_response__: true, type: 'stopped' });
				return;
			}
			if (message.type === 'run' || message.type === 'collect') {
				const { files } = message.context;
				void (async () => {
					try {
						for (const spec of files) await runFile(spec.filepath);
						// Only once every RPC has settled: reporting completion with
						// calls in flight makes Vitest close the channel and lose them.
						respond({
							__vitest_worker_response__: true,
							type: 'testfileFinished',
						});
					} catch (error) {
						respond({
							__vitest_worker_response__: true,
							error,
							type: 'testfileFinished',
						});
					}
				})();
			}
		},
		start: () => Promise.resolve(),
		stop: () => Promise.resolve(),
	};
}

/**
 * Vitest plugin that runs test files inside workerd.
 *
 * ```ts
 * import { nanoflareTest } from '@nanoflare/vitest';
 * import { defineConfig } from 'vitest/config';
 *
 * export default defineConfig({ plugins: [nanoflareTest()] });
 * ```
 */
export function nanoflareTest(options: NanoflareTestOptions = {}): {
	configureVitest: (context: {
		project: { config: { pool?: unknown; poolRunner?: unknown } };
	}) => void;
	name: string;
} {
	const initializer: PoolRunnerInitializer = {
		createPoolWorker: (poolOptions) => createPoolWorker(poolOptions, options),
		name: POOL_NAME,
	};
	return {
		configureVitest(context) {
			context.project.config.poolRunner = initializer;
			context.project.config.pool = POOL_NAME;
		},
		name: 'nanoflare:vitest',
	};
}
