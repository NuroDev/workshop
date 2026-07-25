/**
 * Name of the service binding through which the entry worker reaches the
 * user's worker.
 */
export const USER_SERVICE_BINDING = 'USER';

/** An ES module ready to be embedded into a workerd config. */
export interface WorkerEntryModule {
	/** Raw ES module source code. */
	esModule: string;
	/** Module name inside the workerd config, e.g. `nanoflare-entry.mjs`. */
	name: string;
}

/**
 * The dev-server entry worker. It sits in front of the user's worker inside
 * workerd, proxies every request through the `USER` service binding, and logs
 * a `METHOD /path status (ms)` line per request.
 *
 * The source is kept as a plain string so the package needs no build-time
 * bundling of worker code; it is inlined into the generated workerd config.
 */
export const entryWorkerModule: WorkerEntryModule = {
	esModule: [
		'export default {',
		'	async fetch(request, env) {',
		'		const started = Date.now();',
		`		const response = await env.${USER_SERVICE_BINDING}.fetch(request);`,
		'		const { pathname } = new URL(request.url);',
		"		console.log(request.method + ' ' + pathname + ' ' + response.status + ' (' + (Date.now() - started) + 'ms)');",
		'		return response;',
		'	},',
		'};',
		'',
	].join('\n'),
	name: 'nanoflare-entry.mjs',
};
