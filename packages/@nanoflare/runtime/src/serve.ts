import { Result } from 'better-result';

import { WorkerdConfigError, type WorkerdError } from './errors';
import { WorkerdRuntime } from './runtime';
import { defaultCompatibilityDate, resolveWorkerd } from './workerd';
import {
	generateWorkerdConfig,
	HTTP_SOCKET_NAME,
	type WorkerdSocket,
	type WorkerdWorker,
} from './workerd-config';

/** A worker whose compatibility date may be left to the installed binary. */
export type ServeWorker = Omit<WorkerdWorker, 'compatibilityDate'> & {
	compatibilityDate?: string;
};

export interface ServeOptions {
	/** Path to the workerd binary. Defaults to the bundled `workerd` package binary. */
	binaryPath?: string;
	/** Host for the default socket and for resolved URLs. */
	host?: string;
	/** Receives each line workerd writes to stderr. Defaults to `console.error`. */
	onStderrLine?: (line: string) => void;
	/** Receives each line workerd writes to stdout (incl. worker `console.log`). Defaults to `console.log`. */
	onStdoutLine?: (line: string) => void;
	/** Port for the default socket. `0` (the default) picks a free one. */
	port?: number;
	/**
	 * Sockets to listen on. Defaults to a single `http` socket pointing at the
	 * first worker.
	 */
	sockets?: Array<WorkerdSocket>;
	/** Workers to run. The first is the default socket's target. */
	workers: Array<ServeWorker>;
}

/**
 * Starts workerd for a set of workers: generates the config, spawns the
 * process, and resolves once every socket is listening.
 *
 * This is the one-call entry point; `generateWorkerdConfig` and
 * `WorkerdRuntime` remain available for callers that want to drive the two
 * halves separately.
 *
 * @example
 * ```ts
 * const runtime = await serve({
 * 	workers: [{ name: 'api', source: bundledCode }],
 * });
 * if (Result.isOk(runtime)) console.log(runtime.value.url.href);
 * ```
 */
export async function serve(
	options: ServeOptions,
): Promise<Result<WorkerdRuntime, WorkerdError>> {
	const [firstWorker] = options.workers;
	if (firstWorker === undefined) {
		return Result.err(
			new WorkerdConfigError({ message: 'serve() needs at least one worker.' }),
		);
	}

	const resolved = resolveWorkerd();
	if (Result.isError(resolved)) return Result.err(resolved.error);
	const workerd = resolved.value;
	const fallbackDate = defaultCompatibilityDate(workerd);
	const host = options.host ?? 'localhost';

	const sockets = options.sockets ?? [
		{
			address: `${host}:${options.port ?? 0}`,
			name: HTTP_SOCKET_NAME,
			service: firstWorker.name,
		},
	];

	// `generateWorkerdConfig` throws on inputs that still typecheck (an empty
	// module list, binary content on a text module kind), so it is guarded
	// rather than left to reject out of a `Result`-returning function.
	const config = Result.try({
		catch: (cause) =>
			new WorkerdConfigError({
				message: cause instanceof Error ? cause.message : String(cause),
			}),
		try: () =>
			generateWorkerdConfig({
				sockets,
				workers: options.workers.map((worker) => ({
					...worker,
					compatibilityDate: worker.compatibilityDate ?? fallbackDate,
				})),
			}),
	});
	if (Result.isError(config)) return Result.err(config.error);

	return WorkerdRuntime.start({
		binaryPath: options.binaryPath ?? workerd.binaryPath,
		config: config.value,
		host,
		onStderrLine: options.onStderrLine,
		onStdoutLine: options.onStdoutLine,
		sockets: sockets.map((socket) => socket.name),
	});
}
