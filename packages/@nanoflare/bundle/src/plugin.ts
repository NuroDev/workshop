import { fileURLToPath, pathToFileURL } from 'node:url';

import type { Plugin } from 'rolldown';

import { bundleWorker } from './bundle';

/** Import suffix that turns a worker module into its bundled source string. */
export const WORKER_SOURCE_SUFFIX = '?worker-source';

/**
 * Build-time plugin that inlines a worker's bundled source as a string.
 *
 * It lets internal workers be authored as **real TypeScript** (typechecked,
 * linted, formatted like any other file) while still being shipped as the
 * already-bundled string the bundler-free runtime consumes:
 *
 * ```ts
 * import source from './workers/entry.worker.ts?worker-source';
 * // source === '<bundled js>'
 * ```
 *
 * Add it to a package's `tsdown.config.ts` `plugins` array. The nested bundle
 * uses the same options as any other worker bundle, so what ships is exactly
 * what workerd would have been given at runtime.
 */
export function workerSource(): Plugin {
	return {
		load: async (id) => {
			if (!id.endsWith(WORKER_SOURCE_SUFFIX)) return null;
			const entry = id.slice(0, -WORKER_SOURCE_SUFFIX.length);
			const bundled = await bundleWorker({ entry });
			if (bundled.isErr()) throw bundled.error;
			return `export default ${JSON.stringify(bundled.value)};`;
		},
		name: 'nanoflare:worker-source',
		resolveId: (source, importer) => {
			if (!source.endsWith(WORKER_SOURCE_SUFFIX)) return null;
			const specifier = source.slice(0, -WORKER_SOURCE_SUFFIX.length);
			// Resolve relative to the importer so the nested bundle gets an
			// absolute entry path, independent of the build's cwd.
			const base =
				importer === undefined
					? pathToFileURL(`${process.cwd()}/`)
					: pathToFileURL(importer);
			return `${fileURLToPath(new URL(specifier, base))}${WORKER_SOURCE_SUFFIX}`;
		},
	};
}
