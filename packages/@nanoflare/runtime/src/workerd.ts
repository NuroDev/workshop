import { createRequire } from 'node:module';

import { Result } from 'better-result';

import { WorkerdResolveError } from './errors';

// The workerd npm package is CJS; its default export is the resolved path of
// the platform-specific binary. `createRequire` avoids ESM interop ambiguity
// around that default export.
const require = createRequire(import.meta.url);

/** The installed workerd binary and its metadata. */
export interface ResolvedWorkerd {
	binaryPath: string;
	/** Latest compatibility date supported by this binary (`YYYY-MM-DD`). */
	compatibilityDate: string;
	version: string;
}

/**
 * Resolves the platform-specific workerd binary bundled with the `workerd`
 * npm package.
 */
export function resolveWorkerd(): Result<ResolvedWorkerd, WorkerdResolveError> {
	return Result.try({
		catch: (cause) => new WorkerdResolveError({ cause }),
		try: () => {
			const workerd = require('workerd') as {
				compatibilityDate: string;
				default: string;
				version: string;
			};
			return {
				binaryPath: workerd.default,
				compatibilityDate: workerd.compatibilityDate,
				version: workerd.version,
			};
		},
	});
}

/**
 * The default compatibility date for workers: the latest date the installed
 * binary supports, capped at today because workerd rejects future dates.
 */
export function defaultCompatibilityDate(resolved: ResolvedWorkerd): string {
	const today = new Date().toISOString().slice(0, 10);
	return resolved.compatibilityDate > today ? today : resolved.compatibilityDate;
}
