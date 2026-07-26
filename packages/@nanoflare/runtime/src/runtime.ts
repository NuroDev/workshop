import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import readline from 'node:readline';
import { Readable } from 'node:stream';

import { Result } from 'better-result';
import { z } from 'zod';

import {
	WorkerdAddressInUseError,
	WorkerdSocketNotFoundError,
	WorkerdSpawnError,
	type WorkerdStartError,
	WorkerdStartupError,
} from './errors';
import { resolveWorkerd } from './workerd';
import { HTTP_SOCKET_NAME } from './workerd-config';

const ControlMessageSchema = z.object({
	event: z.literal('listen'),
	port: z.int(),
	socket: z.string(),
});

export interface WorkerdRuntimeOptions {
	/** Path to the workerd binary. Defaults to the bundled `workerd` package binary. */
	binaryPath?: string;
	/** workerd text-format config, e.g. from `generateWorkerdConfig`. */
	config: string;
	/** Host used to build socket URLs. Must match the config's socket addresses. */
	host?: string;
	/** Receives each line workerd writes to stderr. Defaults to `console.error`. */
	onStderrLine?: (line: string) => void;
	/** Receives each line workerd writes to stdout (incl. worker `console.log`). Defaults to `console.log`. */
	onStdoutLine?: (line: string) => void;
	/**
	 * Socket names to await before the runtime is considered ready. Defaults
	 * to a single `http` socket.
	 */
	sockets?: Array<string>;
}

interface StartedProcess {
	controlPipe: Readable;
	process: ChildProcess;
	stateDir: string;
}

function waitForExit(process: ChildProcess): Promise<number | null> {
	return new Promise((resolve) => {
		process.once('exit', (code) => resolve(code));
	});
}

/**
 * Resolves once every required socket has reported a port, or `undefined` if
 * the control pipe ends first (i.e. workerd exited).
 */
async function waitForListen(
	controlPipe: Readable,
	requiredSockets: Array<string>,
): Promise<Map<string, number> | undefined> {
	const pending = new Set(requiredSockets);
	const ports = new Map<string, number>();
	for await (const line of readline.createInterface(controlPipe)) {
		const parsed = Result.try(() => JSON.parse(line) as unknown);
		if (Result.isError(parsed)) continue;
		const message = ControlMessageSchema.safeParse(parsed.value);
		if (!message.success || !pending.has(message.data.socket)) continue;
		ports.set(message.data.socket, message.data.port);
		pending.delete(message.data.socket);
		if (pending.size === 0) return ports;
	}
	return undefined;
}

/**
 * A single running workerd process serving one config. Hot reload is
 * dispose-and-restart: the process is deliberately single-shot so every start
 * reports readiness (or a startup error) through one code path.
 */
export class WorkerdRuntime {
	readonly #exited: Promise<number | null>;
	readonly #host: string;
	readonly #ports: ReadonlyMap<string, number>;
	readonly #process: ChildProcess;

	private constructor(args: {
		exited: Promise<number | null>;
		host: string;
		ports: ReadonlyMap<string, number>;
		process: ChildProcess;
	}) {
		this.#exited = args.exited;
		this.#host = args.host;
		this.#ports = args.ports;
		this.#process = args.process;
	}

	/** Resolves with the exit code once the workerd process exits. */
	get exited(): Promise<number | null> {
		return this.#exited;
	}

	/** Port of the first (or only) socket. */
	get port(): number {
		return this.#firstPort();
	}

	/** Listening port per socket name, resolved even for ephemeral `0`. */
	get ports(): ReadonlyMap<string, number> {
		return this.#ports;
	}

	/** Base URL of the first (or only) socket. */
	get url(): URL {
		return new URL(`http://${this.#host}:${this.#firstPort()}`);
	}

	/**
	 * Writes the config to a temp dir, spawns `workerd serve`, and resolves
	 * once every required socket is listening. Every failure mode surfaces as
	 * a tagged error in the `Result`.
	 */
	static async start(
		options: WorkerdRuntimeOptions,
	): Promise<Result<WorkerdRuntime, WorkerdStartError>> {
		let binaryPath = options.binaryPath;
		if (binaryPath === undefined) {
			const resolved = resolveWorkerd();
			if (Result.isError(resolved)) return Result.err(resolved.error);
			binaryPath = resolved.value.binaryPath;
		}
		const host = options.host ?? 'localhost';
		const requiredSockets = options.sockets ?? [HTTP_SOCKET_NAME];

		const started = await Result.tryPromise({
			catch: (cause) => new WorkerdSpawnError({ cause }),
			try: async (): Promise<StartedProcess> => {
				const stateDir = await mkdtemp(`${tmpdir()}/nanoflare-`);
				const configPath = `${stateDir}/config.capnp`;
				await writeFile(configPath, options.config, 'utf8');

				const process = spawn(
					binaryPath,
					['serve', configPath, '--experimental', '--control-fd=3'],
					{ stdio: ['ignore', 'pipe', 'pipe', 'pipe'] },
				);
				const controlPipe = process.stdio[3];
				if (!(controlPipe instanceof Readable)) {
					process.kill('SIGKILL');
					throw new Error('workerd control pipe (fd 3) is not readable');
				}
				return { controlPipe, process, stateDir };
			},
		});
		if (Result.isError(started)) return Result.err(started.error);
		const { controlPipe, process, stateDir } = started.value;

		const settled = await Result.tryPromise({
			catch: (cause) => new WorkerdSpawnError({ cause }),
			try: async (): Promise<Result<WorkerdRuntime, WorkerdStartError>> => {
				const exited = waitForExit(process);
				// The temp config dir is removed on exit (not dispose) so crashes clean
				// up too. Failures are ignored: the OS reclaims tmpdir eventually.
				void exited.then(() =>
					rm(stateDir, { force: true, recursive: true }).catch(() => {}),
				);

				const onStdoutLine =
					options.onStdoutLine ?? ((line: string) => console.log(line));
				const onStderrLine =
					options.onStderrLine ?? ((line: string) => console.error(line));
				const stderrBuffer: Array<string> = [];
				let buffering = true;
				readline
					.createInterface(process.stdout as Readable)
					.on('line', (line) => onStdoutLine(line));
				readline
					.createInterface(process.stderr as Readable)
					.on('line', (line) => {
						if (buffering) stderrBuffer.push(line);
						onStderrLine(line);
					});

				const spawnError = new Promise<WorkerdSpawnError>((resolve) => {
					process.once('error', (cause) =>
						resolve(new WorkerdSpawnError({ cause })),
					);
				});
				const outcome = await Promise.race([
					waitForListen(controlPipe, requiredSockets).then((ports) => ({
						kind: 'listen' as const,
						ports,
					})),
					exited.then((exitCode) => ({ exitCode, kind: 'exit' as const })),
					spawnError.then((error) => ({ error, kind: 'spawn-error' as const })),
				]);
				buffering = false;

				if (outcome.kind === 'spawn-error') {
					process.kill('SIGKILL');
					return Result.err(outcome.error);
				}
				if (outcome.kind === 'exit' || outcome.ports === undefined) {
					const stderr = stderrBuffer.join('\n');
					const exitCode =
						outcome.kind === 'exit' ? outcome.exitCode : await exited;
					const addressInUse = stderr.match(
						/Address already in use[^=]*= (?<address>\S+)/,
					);
					if (addressInUse?.groups?.address !== undefined) {
						return Result.err(
							new WorkerdAddressInUseError({
								address: addressInUse.groups.address,
							}),
						);
					}
					return Result.err(new WorkerdStartupError({ exitCode, stderr }));
				}

				return Result.ok(
					new WorkerdRuntime({ exited, host, ports: outcome.ports, process }),
				);
			},
		});
		if (Result.isError(settled)) {
			process.kill('SIGKILL');
			return Result.err(settled.error);
		}
		return settled.value;
	}

	/** Base URL of a named socket. */
	urlFor(socketName: string): Result<URL, WorkerdSocketNotFoundError> {
		const port = this.#ports.get(socketName);
		if (port === undefined) {
			return Result.err(
				new WorkerdSocketNotFoundError({
					knownSockets: [...this.#ports.keys()],
					socketName,
				}),
			);
		}
		return Result.ok(new URL(`http://${this.#host}:${port}`));
	}

	/** Kills the workerd process and resolves once it has exited. */
	async dispose(): Promise<void> {
		for (const stream of this.#process.stdio) {
			stream?.destroy();
		}
		// SIGKILL, like Miniflare: workerd has no graceful-shutdown handling
		// worth waiting for in local dev, and SIGTERM can leave the port held.
		this.#process.kill('SIGKILL');
		await this.#exited;
	}

	#firstPort(): number {
		const first = this.#ports.values().next();
		if (first.done === true)
			throw new Error('The workerd runtime has no listening sockets.');
		return first.value;
	}
}
