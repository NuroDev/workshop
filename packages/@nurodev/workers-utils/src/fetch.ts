import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';

/**
 * Body reader exposed by {@link Response}. Used by the `as` option of {@link safeFetch} and
 * by {@link ParseError} to record which reader threw.
 */
export type BodyFormat = 'arrayBuffer' | 'blob' | 'formData' | 'json' | 'text';

/**
 * The underlying `fetch` call rejected before a response arrived: DNS failure, connection
 * refused, TLS error, or any other transport-level problem.
 */
export class NetworkError extends TaggedError('NetworkError')<{
	cause: unknown;
	message: string;
	url: string;
}> {
	constructor(args: { cause: unknown; url: string }) {
		super({
			cause: args.cause,
			message: `Network request to ${args.url} failed: ${describeCause(args.cause)}`,
			url: args.url,
		});
	}
}

/**
 * The `timeout` option elapsed before a response arrived. Distinct from
 * {@link AbortError}, which fires when the caller's own `signal` aborts.
 */
export class TimeoutError extends TaggedError('TimeoutError')<{
	message: string;
	timeoutMs: number;
	url: string;
}> {
	constructor(args: { timeoutMs: number; url: string }) {
		super({
			message: `Request to ${args.url} timed out after ${args.timeoutMs}ms`,
			timeoutMs: args.timeoutMs,
			url: args.url,
		});
	}
}

/**
 * The caller-provided {@link AbortSignal} aborted the request. Distinct from
 * {@link TimeoutError}, which fires when the `timeout` option elapses.
 */
export class AbortError extends TaggedError('AbortError')<{
	message: string;
	url: string;
}> {
	constructor(args: { url: string }) {
		super({
			message: `Request to ${args.url} was aborted`,
			url: args.url,
		});
	}
}

/**
 * The server returned a status that `acceptStatus` rejected. The {@link Response} is
 * attached with its body unread, so callers can still read it.
 */
export class HttpError extends TaggedError('HttpError')<{
	message: string;
	response: Response;
	status: number;
	statusText: string;
	url: string;
}> {
	constructor(args: { response: Response; url: string }) {
		super({
			message: `HTTP ${args.response.status} ${args.response.statusText} from ${args.url}`,
			response: args.response,
			status: args.response.status,
			statusText: args.response.statusText,
			url: args.url,
		});
	}
}

const RETRYABLE_CLIENT_STATUSES: ReadonlySet<number> = new Set([408, 429]);

/**
 * Tells whether the same request can never succeed. A `4xx` status refuses the request as
 * it was sent, so a retry gets the same answer. `408` and `429` are the exceptions,
 * because both ask the caller to try again later.
 */
export function isPermanentHttpError(error: unknown): boolean {
	return (
		HttpError.is(error) &&
		error.status >= 400 &&
		error.status < 500 &&
		!RETRYABLE_CLIENT_STATUSES.has(error.status)
	);
}

/**
 * The body reader, such as `response.json()`, or the `schema` threw. The most common
 * cause is a malformed JSON payload.
 */
export class ParseError extends TaggedError('ParseError')<{
	as: BodyFormat;
	cause: unknown;
	message: string;
	url: string;
}> {
	constructor(args: { as: BodyFormat; cause: unknown; url: string }) {
		super({
			as: args.as,
			cause: args.cause,
			message: `Failed to parse ${args.url} as ${args.as}: ${describeCause(args.cause)}`,
			url: args.url,
		});
	}
}

/**
 * The `schema` passed to {@link safeFetch} rejected the parsed body.
 */
export class ValidationError extends TaggedError('ValidationError')<{
	issues: ReadonlyArray<StandardSchemaV1.Issue>;
	message: string;
	url: string;
}> {
	constructor(args: { issues: ReadonlyArray<StandardSchemaV1.Issue>; url: string }) {
		super({
			issues: args.issues,
			message: `Response body from ${args.url} failed validation: ${args.issues.map((issue) => issue.message).join(', ')}`,
			url: args.url,
		});
	}
}

/**
 * Every error {@link safeFetch} can return. Use with `matchError` from `better-result` for
 * exhaustive handling.
 */
export type FetchError =
	| AbortError
	| HttpError
	| NetworkError
	| ParseError
	| TimeoutError
	| ValidationError;

/**
 * Maps a {@link BodyFormat} to the value its `Response` body reader resolves to.
 */
export type BodyFormatReturnType<F extends BodyFormat> = {
	arrayBuffer: ArrayBuffer;
	blob: Blob;
	formData: FormData;
	json: unknown;
	text: string;
}[F];

/**
 * Options for {@link safeFetch}: the standard {@link RequestInit} plus status acceptance,
 * body parsing, schema validation, and a timeout.
 */
export interface SafeFetchOptions extends RequestInit {
	/**
	 * Decides whether a response status counts as success. A rejected status resolves to
	 * `Err(HttpError)`.
	 *
	 * @default `(status) => status >= 200 && status < 300`
	 */
	acceptStatus?: (status: number) => boolean;

	/**
	 * Body reader to run on a successful response. Without it, and without `schema`,
	 * {@link safeFetch} resolves to `Ok(Response)` and the caller reads the body.
	 */
	as?: BodyFormat;

	/**
	 * [Standard Schema](https://standardschema.dev) validator for the parsed body.
	 * Without `as`, the body is read as JSON.
	 */
	schema?: StandardSchemaV1;

	/**
	 * Request timeout in milliseconds. Composed with `signal` through
	 * {@link AbortSignal.any}, so a timeout resolves to `TimeoutError` and a caller abort
	 * to `AbortError`.
	 */
	timeout?: number;
}

/**
 * The success type of {@link safeFetch} for an option shape: the schema's output when
 * `schema` is set, else the body reader's return type when `as` is set, else `Response`.
 */
export type FetchSuccess<O> = O extends { schema: infer S extends StandardSchemaV1 }
	? StandardSchemaV1.InferOutput<S>
	: O extends { as: infer F extends BodyFormat }
		? BodyFormatReturnType<F>
		: Response;

/**
 * The error union of {@link safeFetch} for an option shape. Each tag appears only when
 * the option that triggers it is set:
 *
 * - {@link NetworkError}, {@link HttpError}: always
 * - {@link TimeoutError}: `timeout`
 * - {@link AbortError}: `signal`
 * - {@link ParseError}: `as` or `schema`
 * - {@link ValidationError}: `schema`
 *
 * An option typed as, for example, `AbortSignal | undefined` does not add its tag. Pass
 * options as object literals to get the tightest union.
 */
export type FetchErrorFor<O> =
	| NetworkError
	| HttpError
	| (O extends { timeout: number } ? TimeoutError : never)
	| (O extends { signal: AbortSignal } ? AbortError : never)
	| (O extends { as: BodyFormat } | { schema: StandardSchemaV1 } ? ParseError : never)
	| (O extends { schema: StandardSchemaV1 } ? ValidationError : never);

/**
 * Wraps {@link fetch} so every failure (network, timeout, abort, rejected status, body
 * parse, schema validation) resolves to a tagged error inside a {@link Result}. Never
 * throws.
 *
 * The success and error types narrow to the options passed. See {@link FetchSuccess} and
 * {@link FetchErrorFor}.
 *
 * ```ts
 * const result = await safeFetch('https://api.example.com/health');
 * if (result.isErr()) {
 * 	return matchError(result.error, {
 * 		HttpError: (e) => `Server said ${e.status}`,
 * 		NetworkError: (e) => `Offline: ${e.message}`,
 * 	});
 * }
 * ```
 *
 * ```ts
 * import { z } from 'zod';
 *
 * const user = await safeFetch('https://api.example.com/me', {
 * 	schema: z.object({ id: z.string(), name: z.string() }),
 * 	timeout: 5_000,
 * });
 * ```
 *
 * @param input The URL, {@link URL}, or {@link Request} to send
 * @param init Standard {@link RequestInit} fields plus `acceptStatus`, `as`, `schema`,
 *   and `timeout`
 * @returns `Ok` with the response, body, or validated body, or `Err` with the failure
 */
export function safeFetch<const O extends SafeFetchOptions = SafeFetchOptions>(
	input: RequestInfo | URL,
	init?: O,
): Promise<Result<FetchSuccess<O>, FetchErrorFor<O>>>;

/**
 * Implements {@link safeFetch} over the widest option and result types.
 */
export async function safeFetch(
	input: RequestInfo | URL,
	init?: SafeFetchOptions,
): Promise<Result<unknown, FetchError>> {
	const url = resolveUrl(input);
	const {
		acceptStatus = isSuccessStatus,
		as,
		schema,
		signal: callerSignal,
		timeout,
		...requestInit
	} = init ?? {};

	const timeoutSignal =
		timeout === undefined ? undefined : AbortSignal.timeout(timeout);
	const signal = composeSignals(timeoutSignal, callerSignal ?? undefined);

	const sent = await Result.tryPromise({
		catch: (cause) =>
			toRequestError({
				cause,
				signal,
				timeout,
				url,
			}),
		try: async () =>
			fetch(input, {
				...requestInit,
				signal,
			}),
	});
	if (sent.isErr()) return Result.err(sent.error);

	const response = sent.value;
	if (!acceptStatus(response.status)) {
		return Result.err(
			new HttpError({
				response,
				url,
			}),
		);
	}

	const format = as ?? (schema ? 'json' : undefined);
	if (format === undefined) return Result.ok(response);

	const read = await Result.tryPromise({
		catch: (cause) =>
			new ParseError({
				as: format,
				cause,
				url,
			}),
		try: async () => {
			const body: unknown = await response[format]();
			return body;
		},
	});
	if (read.isErr()) return Result.err(read.error);
	if (!schema) return Result.ok(read.value);

	const validation = await Result.tryPromise({
		catch: (cause) =>
			new ParseError({
				as: format,
				cause,
				url,
			}),
		try: async () => schema['~standard'].validate(read.value),
	});
	if (validation.isErr()) return Result.err(validation.error);

	if (validation.value.issues) {
		return Result.err(
			new ValidationError({
				issues: validation.value.issues,
				url,
			}),
		);
	}

	return Result.ok(validation.value.value);
}

function toRequestError(args: {
	cause: unknown;
	signal: AbortSignal | undefined;
	timeout: number | undefined;
	url: string;
}): AbortError | NetworkError | TimeoutError {
	const { cause, signal, timeout, url } = args;
	if (!signal?.aborted) {
		return new NetworkError({
			cause,
			url,
		});
	}

	const reason: unknown = signal.reason;
	const isTimeout = reason instanceof DOMException && reason.name === 'TimeoutError';
	if (isTimeout && timeout !== undefined) {
		return new TimeoutError({
			timeoutMs: timeout,
			url,
		});
	}

	return new AbortError({
		url,
	});
}

function composeSignals(
	a: AbortSignal | undefined,
	b: AbortSignal | undefined,
): AbortSignal | undefined {
	if (a && b) return AbortSignal.any([a, b]);
	return a ?? b;
}

function describeCause(cause: unknown): string {
	return cause instanceof Error ? cause.message : String(cause);
}

function isSuccessStatus(status: number): boolean {
	return status >= 200 && status < 300;
}

function resolveUrl(input: RequestInfo | URL): string {
	if (typeof input === 'string') return input;
	if ('href' in input) return input.href;
	return input.url;
}
