import { TaggedError } from 'better-result';

/**
 * The `workerd` npm package (or its platform-specific binary) could not be
 * resolved, e.g. it is not installed or the current platform is unsupported.
 */
export class WorkerdResolveError extends TaggedError('WorkerdResolveError')<{
	cause: unknown;
	message: string;
}>() {
	constructor(args: { cause: unknown }) {
		const causeMessage =
			args.cause instanceof Error ? args.cause.message : String(args.cause);
		super({
			cause: args.cause,
			message: `Could not resolve the workerd binary: ${causeMessage}`,
		});
	}
}

/**
 * Preparing or spawning the workerd process failed before it produced any
 * output, e.g. the config file could not be written or the binary is not
 * executable.
 */
export class WorkerdSpawnError extends TaggedError('WorkerdSpawnError')<{
	cause: unknown;
	message: string;
}>() {
	constructor(args: { cause: unknown }) {
		const causeMessage =
			args.cause instanceof Error ? args.cause.message : String(args.cause);
		super({
			cause: args.cause,
			message: `Could not spawn workerd: ${causeMessage}`,
		});
	}
}

/** workerd could not bind its HTTP socket because the address is taken. */
export class WorkerdAddressInUseError extends TaggedError('WorkerdAddressInUseError')<{
	address: string;
	message: string;
}>() {
	constructor(args: { address: string }) {
		super({
			address: args.address,
			message:
				`Address ${args.address} is already in use. ` +
				'Stop the other server or pick a different port.',
		});
	}
}

/**
 * workerd exited before reporting a listening socket. Usually caused by an
 * invalid config or a syntax error in a worker module; `stderr` carries the
 * runtime's own diagnostics.
 */
export class WorkerdStartupError extends TaggedError('WorkerdStartupError')<{
	exitCode: number | null;
	message: string;
	stderr: string;
}>() {
	constructor(args: { exitCode: number | null; stderr: string }) {
		super({
			exitCode: args.exitCode,
			message: `workerd exited with code ${args.exitCode} before it was ready.\n${
				args.stderr.length > 0
					? `Runtime stderr:\n${args.stderr}`
					: 'No stderr output.'
			}`,
			stderr: args.stderr,
		});
	}
}

/**
 * The requested configuration is not runnable, e.g. no workers were supplied.
 * Reported as a `Result` rather than thrown so callers keep a single error
 * channel.
 */
export class WorkerdConfigError extends TaggedError('WorkerdConfigError')<{
	message: string;
}>() {
	constructor(args: { message: string }) {
		super({ message: args.message });
	}
}

/** No socket with the requested name is listening. */
export class WorkerdSocketNotFoundError extends TaggedError(
	'WorkerdSocketNotFoundError',
)<{
	knownSockets: Array<string>;
	message: string;
	socketName: string;
}>() {
	constructor(args: { knownSockets: Array<string>; socketName: string }) {
		super({
			knownSockets: args.knownSockets,
			message: `No socket named "${args.socketName}" is listening. Known sockets: ${
				args.knownSockets.join(', ') || '(none)'
			}.`,
			socketName: args.socketName,
		});
	}
}

/**
 * Failure modes of {@link WorkerdRuntime.start} specifically. Kept separate
 * from {@link WorkerdError} so exhaustive matching on `start()` has no
 * provably dead branches.
 */
export type WorkerdStartError =
	| WorkerdAddressInUseError
	| WorkerdResolveError
	| WorkerdSpawnError
	| WorkerdStartupError;

/** Every failure mode of the runtime, including config composition in `serve`. */
export type WorkerdError = WorkerdConfigError | WorkerdStartError;
