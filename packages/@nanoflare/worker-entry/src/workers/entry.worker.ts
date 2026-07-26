/**
 * The dev-server entry worker: sits in front of the user's worker inside
 * workerd, proxies every request through the `USER` service binding, and logs
 * one `METHOD /path status (ms)` line per request.
 *
 * This is **real worker code**, not a template string: it is typechecked,
 * linted and formatted like any other source file, and bundled into a string
 * at package build time by `@nanoflare/bundle`'s `?worker-source` plugin.
 */

interface EntryEnv {
	USER: {
		fetch(request: Request): Promise<Response>;
	};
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
