import type { WorkerdBindings } from '@nanoflare/runtime';

/** Minimal shape of the execution context workerd passes to handlers. */
export interface ExecutionContextLike {
	waitUntil(promise: Promise<unknown>): void;
}

export type WorkerFetchHandler = (
	request: Request,
	env: Record<string, unknown>,
	ctx: ExecutionContextLike,
) => Promise<Response> | Response;

export interface WorkerOptions {
	/** Bindings exposed on `env`, keyed by binding name. */
	bindings?: WorkerdBindings;
	/** Workers compatibility date (`YYYY-MM-DD`). */
	compatibilityDate?: string;
	/** Workers compatibility flags, e.g. `nodejs_compat`. */
	compatibilityFlags?: Array<string>;
	fetch: WorkerFetchHandler;
	/** Worker name, used as the workerd service name. */
	name: string;
}

/**
 * Configuration carried by a declared worker, minus the handler.
 *
 * Held under a symbol rather than as plain properties so the returned object
 * stays a clean workerd `ExportedHandler`: workerd inspects the default
 * export's own properties, and stray non-handler keys are a liability.
 */
export type WorkerDefinition = Omit<WorkerOptions, 'fetch'>;

/**
 * Key the worker's configuration hangs off.
 *
 * `Symbol.for` rather than a plain symbol: a declared worker is typically
 * bundled, so the reader holds a *different copy* of this module and only the
 * global symbol registry gives both copies the same key.
 */
export const WORKER_DEFINITION = Symbol.for('nanoflare.worker-definition');

/** A declared worker: a workerd module default export plus its config. */
export interface NanoflareWorker {
	fetch: WorkerFetchHandler;
	readonly [WORKER_DEFINITION]: WorkerDefinition;
}

/**
 * Declares a worker.
 *
 * The result is a valid workerd `export default` — it carries `fetch` — and
 * simultaneously describes the worker to nanoflare's tooling:
 *
 * ```ts
 * import { cf } from 'nanoflare';
 *
 * export default cf.worker({
 * 	compatibilityDate: '2026-06-01',
 * 	fetch: () => Response.json({ ok: true }),
 * 	name: 'my-worker',
 * });
 * ```
 */
export function worker(options: WorkerOptions): NanoflareWorker {
	const { fetch, ...definition } = options;
	return Object.defineProperty({ fetch }, WORKER_DEFINITION, {
		// Non-enumerable so the handler object still looks like a plain
		// `{ fetch }` to anything that enumerates it, including workerd.
		enumerable: false,
		value: Object.freeze({ ...definition }),
		writable: false,
	}) as NanoflareWorker;
}

/**
 * Reads the configuration off a declared worker, or `undefined` for a plain
 * `export default { fetch }`.
 */
export function getWorkerDefinition(value: unknown): WorkerDefinition | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const definition = (value as Record<PropertyKey, unknown>)[WORKER_DEFINITION];
	return definition === undefined ? undefined : (definition as WorkerDefinition);
}

/** Whether a value was declared with {@link worker}. */
export function isNanoflareWorker(value: unknown): value is NanoflareWorker {
	return getWorkerDefinition(value) !== undefined;
}
