import { fileURLToPath, pathToFileURL } from 'node:url';

import { Result } from 'better-result';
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
			if (Result.isError(bundled)) throw bundled.error;
			return `export default ${JSON.stringify(bundled.value)};`;
		},
		name: 'nanoflare:worker-source',
		resolveId: async function (source, importer) {
			if (!source.endsWith(WORKER_SOURCE_SUFFIX)) return null;
			const specifier = source.slice(0, -WORKER_SOURCE_SUFFIX.length);
			// Defer to the bundler's own resolution so bare package specifiers
			// (`@nanoflare/worker-entry`) go through the exports map, exactly
			// like relative paths do.
			const resolved = await this.resolve(specifier, importer, { skipSelf: true });
			if (resolved !== null) return `${resolved.id}${WORKER_SOURCE_SUFFIX}`;
			// Fall back to URL resolution for relative paths the resolver
			// declined (e.g. an extensionless entry outside the module graph).
			const base =
				importer === undefined
					? pathToFileURL(`${process.cwd()}/`)
					: pathToFileURL(importer);
			return `${fileURLToPath(new URL(specifier, base))}${WORKER_SOURCE_SUFFIX}`;
		},
	};
}
