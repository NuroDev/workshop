import { calculateSuiteHash, createFileTask } from '@vitest/runner/utils';
import { Result } from 'better-result';

import { type HarnessNode, runTestFileInWorkerd } from './run-in-workerd';

/**
 * A birpc request frame. Vitest's pool creates the RPC channel and pipes it
 * through `PoolWorker.send` / the worker's `message` events, so the pool can
 * call `RuntimeRPC` methods simply by emitting frames of this shape.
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

type Listener = (arg: unknown) => void;

export interface NanoflareTestOptions {
	/** Workers compatibility flags for the test worker. */
	compatibilityFlags?: Array<string>;
}

/** Name Vitest knows this pool by. Must not collide with a built-in. */
const POOL_NAME = 'nanoflare';

function isTest(node: HarnessNode): boolean {
	return node.type === 'test';
}

/**
 * Rebuilds `@vitest/runner` task objects from the harness's serialisable
 * tree. Ids come from the runner's own helpers: Vitest looks the file up in
 * `state.idMap` by a hash it computes independently, so a mismatch makes the
 * module invisible to the summary and the exit code.
 */
function buildTasks(
	nodes: Array<HarnessNode>,
	file: ReturnType<typeof createFileTask>,
	parent: unknown,
) {
	return nodes.map((node) => {
		if (isTest(node)) {
			return {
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
				type: 'test',
			};
		}
		const suite: Record<string, unknown> = {
			file,
			id: '',
			meta: {},
			mode: 'run',
			name: node.name,
			suite: parent,
			tasks: [],
			type: 'suite',
		};
		suite.tasks = buildTasks(node.tasks ?? [], file, suite);
		return suite;
	});
}

/** True when any test in the tree failed. */
function hasFailure(nodes: Array<HarnessNode>): boolean {
	return nodes.some((node) =>
		isTest(node) ? node.state === 'fail' : hasFailure(node.tasks ?? []),
	);
}

/** Walks a built tree emitting the packs and events Vitest's reporters expect. */
function collectUpdates(
	tasks: Array<Record<string, unknown>>,
	packs: Array<unknown>,
	events: Array<unknown>,
): void {
	for (const task of tasks) {
		if (task.type === 'test') {
			events.push([task.id, 'test-prepare', undefined]);
			packs.push([task.id, task.result, task.meta]);
			events.push([task.id, 'test-finished', undefined]);
		} else {
			events.push([task.id, 'suite-prepare', undefined]);
			collectUpdates(task.tasks as Array<Record<string, unknown>>, packs, events);
			events.push([task.id, 'suite-finished', undefined]);
		}
	}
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
	configureVitest: (context: { project: { config: Record<string, unknown> } }) => void;
	name: string;
} {
	return {
		configureVitest(context) {
			const initializer = {
				createPoolWorker: (poolOptions: {
					project: { config: { name?: string; root: string } };
				}) => createNanoflarePoolWorker(poolOptions, options),
				name: POOL_NAME,
			};
			context.project.config.poolRunner = initializer;
			context.project.config.pool = POOL_NAME;
		},
		name: 'nanoflare:vitest',
	};
}

function createNanoflarePoolWorker(
	poolOptions: { project: { config: { name?: string; root: string } } },
	options: NanoflareTestOptions,
) {
	const listeners = new Map<string, Set<Listener>>();
	const pending = new Map<string, (response: RpcResponse) => void>();
	let nextId = 0;

	function emit(event: string, arg: unknown): void {
		for (const listener of listeners.get(event) ?? []) listener(arg);
	}

	function respond(type: string, error?: unknown): void {
		emit('message', { __vitest_worker_response__: true, error, type });
	}

	/** Calls a `RuntimeRPC` method on Vitest and waits for its acknowledgement. */
	function rpc(method: string, args: Array<unknown>): Promise<void> {
		nextId += 1;
		const id = `nanoflare-${nextId}`;
		return new Promise((resolve, reject) => {
			pending.set(id, (response) => {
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

		const file = createFileTask(filepath, config.root, config.name, POOL_NAME);
		if (Result.isError(outcome)) {
			file.result = {
				errors: [{ message: outcome.error.message, name: 'TestRunError' }],
				state: 'fail',
			};
		} else {
			file.tasks = buildTasks(
				outcome.value.tasks,
				file,
				file,
			) as unknown as typeof file.tasks;
			// Without a file result the module is not counted in the summary.
			file.result = {
				state: hasFailure(outcome.value.tasks) ? 'fail' : 'pass',
			} as typeof file.result;
		}
		// Ids are positional and derived from the parent, so hashing must happen
		// after the tree is fully assembled.
		calculateSuiteHash(file);

		// Register the module before reporting results: Vitest asserts that
		// every event id is known, and throws otherwise.
		await rpc('onCollected', [[file]]);

		const packs: Array<unknown> = [];
		const events: Array<unknown> = [];
		events.push([file.id, 'suite-prepare', undefined]);
		collectUpdates(
			file.tasks as unknown as Array<Record<string, unknown>>,
			packs,
			events,
		);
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
		send(message: unknown) {
			const frame = message as Record<string, unknown>;
			// Anything without the request marker is a birpc frame; the only
			// ones we care about are acknowledgements of our own calls.
			if (frame.__vitest_worker_request__ !== true) {
				if (frame.t === 's')
					pending.get(frame.i as string)?.(frame as unknown as RpcResponse);
				return;
			}
			if (frame.type === 'start') {
				respond('started');
				return;
			}
			if (frame.type === 'stop') {
				respond('stopped');
				return;
			}
			if (frame.type === 'run' || frame.type === 'collect') {
				const context = frame.context as { files: Array<{ filepath: string }> };
				void (async () => {
					try {
						for (const spec of context.files) await runFile(spec.filepath);
						// Only after every RPC settles: reporting completion with
						// calls in flight makes Vitest close the channel and lose them.
						respond('testfileFinished');
					} catch (error) {
						respond('testfileFinished', error);
					}
				})();
			}
		},
		start: () => Promise.resolve(),
		stop: () => Promise.resolve(),
	};
}
