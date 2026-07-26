import { mkdir, readFile } from 'node:fs/promises';

import { workerInputOptions } from '@nanoflare/bundle';
import type { NanoflareConfig } from '@nanoflare/config';
import {
	defaultCompatibilityDate,
	generateWorkerdConfig,
	HTTP_SOCKET_NAME,
	resolveWorkerd,
	type WorkerdError,
	WorkerdRuntime,
} from '@nanoflare/runtime';
import entryWorkerSource from '@nanoflare/worker-entry?worker-source';
import { USER_SERVICE_BINDING } from '@nanoflare/worker-entry/binding';
import { Result, TaggedError } from 'better-result';
import { watch } from 'rolldown';

const BUNDLE_FILE_NAME = 'entry.mjs';
const ENTRY_SERVICE = 'nanoflare:entry';
const USER_MODULE_NAME = 'index.mjs';

/** Bundling the worker entry failed (missing entry, syntax error, bad import, ...). */
export class BundleError extends TaggedError('BundleError')<{
	cause: unknown;
	message: string;
}>() {
	constructor(args: { cause: unknown }) {
		const causeMessage =
			args.cause instanceof Error ? args.cause.message : String(args.cause);
		super({ cause: args.cause, message: `Bundling failed: ${causeMessage}` });
	}
}

/**
 * Reading or preparing the bundle output directory failed. Distinct from
 * {@link BundleError} so a permissions problem is not reported as a build
 * failure.
 */
export class BundleOutputError extends TaggedError('BundleOutputError')<{
	cause: unknown;
	message: string;
}>() {
	constructor(args: { cause: unknown }) {
		const causeMessage =
			args.cause instanceof Error ? args.cause.message : String(args.cause);
		super({
			cause: args.cause,
			message: `Bundle output unavailable: ${causeMessage}`,
		});
	}
}

/** Union of every failure mode of {@link startDevServer}. */
export type DevServerError = BundleError | BundleOutputError | WorkerdError;

/** Everything the dev server does is reported as one of these events. */
export type DevServerEvent =
	| { durationMs: number; type: 'bundle-end' }
	| { error: BundleError; type: 'bundle-error' }
	| { error: BundleOutputError; type: 'output-error' }
	| { error: WorkerdError; type: 'runtime-error' }
	| { line: string; type: 'runtime-stderr' }
	| { line: string; type: 'runtime-stdout' }
	| { type: 'bundle-start' }
	| { type: 'ready'; url: URL }
	| { type: 'reload'; url: URL };

export interface DevServerOptions {
	/** Resolved nanoflare config (see `parseConfig` in `@nanoflare/config`). */
	config: NanoflareConfig;
	/** Project directory the entry path is resolved against. Defaults to `process.cwd()`. */
	cwd?: string;
	/** Receives every dev-server event. Defaults to a console logger. */
	onEvent?: (event: DevServerEvent) => void;
	/** Directory for bundled output. Defaults to `<cwd>/.nanoflare/<name>`. */
	outDir?: string;
}

export interface DevServer {
	/** Base URL of the running dev server. */
	readonly url: URL;
	/** Stops the file watcher and the workerd process. */
	dispose(): Promise<void>;
}

function logEventToConsole(event: DevServerEvent): void {
	switch (event.type) {
		case 'bundle-end':
			console.log(`[nanoflare] bundled in ${event.durationMs}ms`);
			break;
		case 'bundle-error':
		case 'output-error':
		case 'runtime-error':
			console.error(`[nanoflare] ${event.error.message}`);
			break;
		case 'ready':
			console.log(`[nanoflare] ready at ${event.url.href}`);
			break;
		case 'reload':
			console.log(`[nanoflare] reloaded at ${event.url.href}`);
			break;
		case 'runtime-stderr':
			console.error(event.line);
			break;
		case 'runtime-stdout':
			console.log(event.line);
			break;
		default:
			break;
	}
}

function toErrorEvent(error: DevServerError): DevServerEvent {
	if (error instanceof BundleError) return { error, type: 'bundle-error' };
	if (error instanceof BundleOutputError) return { error, type: 'output-error' };
	return { error, type: 'runtime-error' };
}

/**
 * Bundles the worker entry with Rolldown in watch mode and serves it with
 * workerd, restarting the runtime on every rebuild. Resolves once the first
 * build is being served (or the first build/startup failed).
 *
 * The served topology is two workerd services: `nanoflare:entry` (the
 * `@nanoflare/worker-entry` request logger) fronting `user:<name>` (the
 * bundled user worker) through a service binding.
 */
export async function startDevServer(
	options: DevServerOptions,
): Promise<Result<DevServer, DevServerError>> {
	const { config } = options;
	const cwd = options.cwd ?? process.cwd();
	const outDir = options.outDir ?? `${cwd}/.nanoflare/${config.name}`;
	const onEvent = options.onEvent ?? logEventToConsole;

	const resolved = resolveWorkerd();
	if (Result.isError(resolved)) return Result.err(resolved.error);
	const workerd = resolved.value;
	const compatibilityDate =
		config.compatibilityDate ?? defaultCompatibilityDate(workerd);
	const userService = `user:${config.name}`;

	const prepared = await Result.tryPromise({
		catch: (cause) => new BundleOutputError({ cause }),
		try: () => mkdir(outDir, { recursive: true }),
	});
	if (Result.isError(prepared)) return Result.err(prepared.error);

	// `generation` invalidates queued restarts: every rebuild (and dispose)
	// bumps it, and a queued restart only runs if it is still the newest.
	let generation = 0;
	let queue = Promise.resolve();
	let runtime: WorkerdRuntime | undefined;
	let lastServedCode: string | undefined;
	let port = config.port;
	let url: URL | undefined;

	let settleFirst: ((result: Result<URL, DevServerError>) => void) | undefined;
	const first = new Promise<Result<URL, DevServerError>>((resolve) => {
		settleFirst = resolve;
	});
	function settle(result: Result<URL, DevServerError>): void {
		settleFirst?.(result);
		settleFirst = undefined;
	}

	async function restart(): Promise<
		Result<{ changed: boolean; url: URL }, DevServerError>
	> {
		const code = await Result.tryPromise({
			catch: (cause) => new BundleOutputError({ cause }),
			try: () => readFile(`${outDir}/${BUNDLE_FILE_NAME}`, 'utf8'),
		});
		if (Result.isError(code)) return Result.err(code.error);

		// The watcher can rebuild without the output changing (e.g. its initial
		// double build). Restarting would kill in-flight requests for nothing.
		if (runtime !== undefined && code.value === lastServedCode) {
			return Result.ok({ changed: false, url: runtime.url });
		}

		if (runtime !== undefined) {
			await runtime.dispose();
			runtime = undefined;
		}

		const workerdConfig = generateWorkerdConfig({
			sockets: [
				{
					address: `${config.host}:${port}`,
					name: HTTP_SOCKET_NAME,
					service: ENTRY_SERVICE,
				},
			],
			workers: [
				{
					bindings: [{ name: USER_SERVICE_BINDING, service: userService }],
					compatibilityDate,
					name: ENTRY_SERVICE,
					source: entryWorkerSource,
				},
				{
					compatibilityDate,
					compatibilityFlags: config.compatibilityFlags,
					name: userService,
					source: { content: code.value, name: USER_MODULE_NAME },
				},
			],
		});

		const started = await WorkerdRuntime.start({
			binaryPath: workerd.binaryPath,
			config: workerdConfig,
			host: config.host,
			onStderrLine: (line) => onEvent({ line, type: 'runtime-stderr' }),
			onStdoutLine: (line) => onEvent({ line, type: 'runtime-stdout' }),
		});
		if (Result.isError(started)) return Result.err(started.error);
		runtime = started.value;
		lastServedCode = code.value;
		// Pin an ephemeral port (config.port === 0) after the first start so
		// the URL stays stable across hot reloads.
		port = runtime.port;
		return Result.ok({ changed: true, url: runtime.url });
	}

	function scheduleRestart(): void {
		generation += 1;
		const current = generation;
		queue = queue.then(async () => {
			const guarded = await Result.tryPromise({
				catch: (cause) => new BundleError({ cause }),
				try: async () => {
					if (current !== generation) return;
					const restarted = await restart();
					if (Result.isError(restarted)) {
						onEvent(toErrorEvent(restarted.error));
						settle(Result.err(restarted.error));
						return;
					}
					const isFirst = url === undefined;
					url = restarted.value.url;
					if (isFirst) {
						onEvent({ type: 'ready', url });
					} else if (restarted.value.changed) {
						onEvent({ type: 'reload', url });
					}
					settle(Result.ok(url));
				},
			});
			// A throw here (e.g. from a user `onEvent` handler) would otherwise
			// leave `first` pending forever and poison the queue for every
			// subsequent rebuild.
			if (Result.isError(guarded)) {
				settle(Result.err(guarded.error));
			}
		});
	}

	const started = Result.try({
		catch: (cause) => new BundleError({ cause }),
		try: () =>
			watch({
				// Same module resolution as a one-shot `bundleWorker`, but written
				// to disk so each rebuild can be read back and served.
				...workerInputOptions({ cwd, entry: config.entry }),
				output: {
					codeSplitting: false,
					dir: outDir,
					entryFileNames: BUNDLE_FILE_NAME,
					format: 'esm',
				},
			}),
	});
	if (Result.isError(started)) return Result.err(started.error);
	const watcher = started.value;

	watcher.on('event', async (event) => {
		if (event.code === 'BUNDLE_START') {
			onEvent({ type: 'bundle-start' });
		} else if (event.code === 'BUNDLE_END') {
			await event.result.close();
			onEvent({ durationMs: Math.round(event.duration), type: 'bundle-end' });
			scheduleRestart();
		} else if (event.code === 'ERROR') {
			const error = new BundleError({ cause: event.error });
			onEvent({ error, type: 'bundle-error' });
			settle(Result.err(error));
		}
	});

	const firstResult = await first;
	if (Result.isError(firstResult)) {
		// Best-effort cleanup: a failure here must not mask the real error.
		await Result.tryPromise({
			catch: (cause) => new BundleError({ cause }),
			try: async () => {
				await watcher.close();
				await runtime?.dispose();
			},
		});
		return Result.err(firstResult.error);
	}
	const firstUrl = firstResult.value;

	return Result.ok({
		async dispose(): Promise<void> {
			generation += 1;
			await queue;
			await watcher.close();
			await runtime?.dispose();
			runtime = undefined;
		},
		get url(): URL {
			return url ?? firstUrl;
		},
	});
}
