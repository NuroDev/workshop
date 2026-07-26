/**
 * How callers describe worker code to nanoflare.
 *
 * The core is deliberately **bundler-free**: every form here is code that is
 * already bundled. Turning an entry path into one of these is the job of a
 * separate package (`@nanoflare/bundle`) or of a build-time plugin, which
 * keeps this package a pure workerd process/config library.
 */

/** Module kinds workerd can load, mapped to their capnp union fields. */
export type WorkerModuleType = 'commonjs' | 'data' | 'esm' | 'json' | 'text' | 'wasm';

/** A single module inside a worker bundle. */
export interface WorkerModule {
	/** Module body. Binary kinds (`data`, `wasm`) take bytes. */
	content: string | Uint8Array;
	/** Name used to import the module, e.g. `index.mjs`. */
	name: string;
	/** Defaults to `esm`. */
	type?: WorkerModuleType;
}

/**
 * Already-bundled worker code. Accepts, in order of convenience:
 *
 * - a bare string — one ES module, named `index.mjs`
 * - a single {@link WorkerModule}
 * - an array of modules, where the **first is the main module**
 */
export type WorkerSource = Array<WorkerModule> | string | WorkerModule;

/** Module name given to a `WorkerSource` supplied as a bare string. */
export const DEFAULT_MODULE_NAME = 'index.mjs';

/**
 * Normalises any {@link WorkerSource} shorthand into the canonical module
 * list. The first entry is always the main module.
 */
export function normaliseWorkerSource(source: WorkerSource): Array<WorkerModule> {
	if (typeof source === 'string') {
		return [
			{
				content: source,
				name: DEFAULT_MODULE_NAME,
				type: 'esm',
			},
		];
	}

	const modules = Array.isArray(source) ? source : [source];
	if (modules.length === 0) {
		throw new Error('A worker source must contain at least one module.');
	}

	return modules.map((module) => ({
		...module,
		type: module.type ?? 'esm',
	}));
}
