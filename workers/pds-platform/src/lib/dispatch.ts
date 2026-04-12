import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { env } from 'cloudflare:workers';

/**
 * Detect if we're running in local development (no dispatch namespace available).
 * In local dev, `PDS_DISPATCH` will be undefined or throw when used,
 * while `PDS_LOADER` is available via worker_loaders.
 */
export function isLocalDev(): boolean {
	try {
		// In production, PDS_DISPATCH is a DispatchNamespace binding.
		// In local dev with wrangler, dispatch_namespaces aren't available,
		// so we fall back to the worker loader.
		return !env.PDS_DISPATCH;
	} catch {
		return true;
	}
}

/**
 * Read the pre-bundled PDS worker script from disk.
 */
async function getPdsWorkerScript(): Promise<string> {
	const scriptPath = path.resolve(
		path.dirname(new URL(import.meta.url).pathname),
		'../../pds-template/dist/pds-worker.js',
	);
	return readFile(scriptPath, 'utf-8');
}

/**
 * Get a Fetcher for a user's PDS worker by script name.
 *
 * - **Production:** Uses the `PDS_DISPATCH` dispatch namespace binding.
 * - **Local dev:** Uses `PDS_LOADER` Dynamic Worker Loader to load
 *   the pre-bundled PDS worker script with the user's env vars from D1.
 */
export async function getPdsWorkerFetcher(
	scriptName: string,
	workerEnv?: Record<string, string>,
): Promise<Fetcher> {
	if (!isLocalDev()) {
		return env.PDS_DISPATCH.get(scriptName);
	}

	// Local dev: use Dynamic Worker Loader
	const stub = env.PDS_LOADER.get(scriptName, async () => {
		const script = await getPdsWorkerScript();
		return {
			compatibilityDate: '2026-04-03',
			compatibilityFlags: ['nodejs_compat'],
			env: workerEnv ?? {},
			mainModule: 'pds-worker.js',
			modules: {
				'pds-worker.js': script,
			},
		};
	});

	// WorkerStub is compatible with Fetcher for .fetch() calls
	return stub as unknown as Fetcher;
}
