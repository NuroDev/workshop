import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { env } from 'cloudflare:workers';

/**
 * Detect if we're running in local development.
 *
 * Checks whether real Cloudflare credentials are configured. The dispatch
 * namespace binding exists in both environments (wrangler defines it), but
 * it doesn't actually function locally — so we can't rely on its presence.
 */
export function isLocalDev(): boolean {
	const token = env.CLOUDFLARE_API_TOKEN;
	return !token || token === 'your-cloudflare-api-token' || token.startsWith('your-');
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
