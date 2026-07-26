import bundledEntryWorker from './workers/entry.worker.ts?worker-source';

/**
 * Name of the service binding through which the entry worker reaches the
 * user's worker.
 */
export const USER_SERVICE_BINDING = 'USER';

/**
 * Bundled source of the entry worker, ready to pass to `@nanoflare/runtime`
 * as a `WorkerSource`. Authored as real TypeScript in
 * `src/workers/entry.worker.ts` and inlined at build time.
 */
export const entryWorkerSource: string = bundledEntryWorker;
