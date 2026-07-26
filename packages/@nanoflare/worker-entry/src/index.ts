/**
 * The dev-server entry worker: sits in front of the user's worker inside
 * workerd, proxies every request through the `USER` service binding, and logs
 * one `METHOD /path status (ms)` line per request.
 *
 * This package **is** the worker — its default export is a workerd module, not
 * a string. Consumers that need it as already-bundled source import it through
 * `@nanoflare/bundle`'s plugin:
 *
 * ```ts
 * import entrySource from '@nanoflare/worker-entry?worker-source';
 * ```
 *
 * Only handlers may be exported from this module at runtime (workerd reads
 * named exports as entrypoints); the binding name lives in `./binding`.
 */

/** The subset of `env` this worker needs. */
export interface EntryEnv {
	USER: { fetch(request: Request): Promise<Response> };
}

export default {
	async fetch(request: Request, env: EntryEnv): Promise<Response> {
		const started = Date.now();
		const response = await env.USER.fetch(request);
		const { pathname } = new URL(request.url);
		console.log(
			`${request.method} ${pathname} ${response.status} (${Date.now() - started}ms)`,
		);
		return response;
	},
};
