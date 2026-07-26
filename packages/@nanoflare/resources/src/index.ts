import { worker } from './worker';

export {
	type ExecutionContextLike,
	getWorkerDefinition,
	isNanoflareWorker,
	type NanoflareWorker,
	WORKER_DEFINITION,
	worker,
	type WorkerDefinition,
	type WorkerFetchHandler,
	type WorkerOptions,
} from './worker';

/**
 * The resource namespace: every kind of resource nanoflare can define.
 *
 * ```ts
 * import { cf } from 'nanoflare';
 *
 * export default cf.worker({ name: 'my-worker', fetch: () => new Response('hi') });
 * ```
 */
export const cf = {
	worker,
};
