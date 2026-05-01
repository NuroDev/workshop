import { Result } from 'better-result';
import {
	AbortError,
	HttpError,
	NetworkError,
	ParseError,
	TimeoutError,
	ValidationError,
	type BodyFormat,
	type FetchError,
} from '~/errors';

/**
 * Options for {@link safeFetch}. Extends the standard {@link RequestInit} with
 * status-acceptance, body-parsing, schema-validation, and timeout controls.
 *
 * @typeParam T - The type produced by `schema.parse`, when `schema` is provided.
 */
/**
 * Maps a {@link BodyFormat} literal to the value returned by the matching
 * `Response` body reader.
 */
export type BodyFormatReturnType<F extends BodyFormat> = {
	arrayBuffer: ArrayBuffer;
	blob: Blob;
	formData: FormData;
	json: unknown;
	text: string;
}[F];

export interface SafeFetchOptions<T = unknown> extends RequestInit {
	/**
	 * Predicate used to decide whether a response status counts as success.
	 * When the predicate returns `false`, `safeFetch` resolves to
	 * `Err(HttpError)`.
	 *
	 * @defaultValue `(status) => status >= 200 && status < 300`
	 */
	acceptStatus?: (status: number) => boolean;

	/**
	 * Body reader to invoke on the successful response. When omitted (and no
	 * `schema` is provided), `safeFetch` resolves to `Ok(Response)` and the
	 * caller is responsible for reading the body.
	 */
	as?: BodyFormat;

	/**
	 * Validator applied to the parsed body. Any object exposing a
	 * `parse(input: unknown): T` method works — zod, valibot, arktype, or a
	 * hand-rolled validator. When provided without `as`, `as` defaults to
	 * `'json'`. Throws inside `parse` are caught and surfaced as
	 * `Err(ValidationError)`.
	 */
	schema?: {
		parse: (input: unknown) => T;
	};

	/**
	 * Request timeout in milliseconds. Composed with `signal` via
	 * {@link AbortSignal.any}, so a caller-provided abort and a timeout are
	 * disambiguated into `AbortError` vs `TimeoutError`.
	 */
	timeout?: number;
}

/**
 * Wraps {@link fetch} so every failure mode (network, timeout, abort,
 * non-2xx, body parse, schema validation) surfaces as a discriminated
 * `TaggedError` inside a {@link Result}. Never throws.
 *
 * Three overloads narrow the success type based on `as` / `schema`:
 *
 * 1. No `as` and no `schema` → `Result<Response, FetchError>`
 * 2. `as: F` → `Result<BodyFormatReturnType<F>, FetchError>`
 *    (e.g. `as: 'arrayBuffer'` → `ArrayBuffer`, `as: 'text'` → `string`,
 *    `as: 'json'` → `unknown`)
 * 3. `schema: { parse }` → `Result<T, FetchError>` (`as` defaults to `'json'`)
 *
 * @param input - The URL, {@link URL} instance, or {@link Request} to send.
 * @param init  - Standard {@link RequestInit} fields plus `acceptStatus`, `as`, `schema`, and `timeout`.
 *
 * @returns A promise that resolves to a {@link Result} — `Ok` on success, `Err<FetchError>` on any failure.
 *
 * @example Plain `Response`
 * ```ts
 * const result = await safeFetch('https://api.example.com/health');
 * if (result.isErr()) return handle(result.error);
 * console.log(await result.value.text());
 * ```
 *
 * @example Parse JSON with a schema and a timeout
 * ```ts
 * import { z } from 'zod';
 *
 * const User = z.object({ id: z.string(), name: z.string() });
 *
 * const user = await safeFetch('https://api.example.com/me', {
 *     headers: { authorization: `Bearer ${token}` },
 *     schema: User,
 *     timeout: 5_000,
 * });
 * if (user.isOk()) console.log(user.value.name); // typed as string
 * ```
 *
 * @example Exhaustive error handling with `matchError`
 * ```ts
 * import { matchError } from 'better-result';
 *
 * if (result.isErr()) {
 *     return matchError(result.error, {
 *         AbortError: () => 'cancelled',
 *         HttpError: (e) => `server said ${e.status}`,
 *         NetworkError: (e) => `offline: ${e.message}`,
 *         ParseError: () => 'bad body',
 *         TimeoutError: (e) => `slow (>${e.timeoutMs}ms)`,
 *         ValidationError: () => 'shape mismatch',
 *     });
 * }
 * ```
 */
export function safeFetch(
	input: RequestInfo | URL,
	init?: Omit<SafeFetchOptions, 'as' | 'schema'>,
): Promise<Result<Response, FetchError>>;

export function safeFetch<T>(
	input: RequestInfo | URL,
	init: Omit<SafeFetchOptions<T>, 'schema'> & {
		schema: { parse(input: unknown): T };
	},
): Promise<Result<T, FetchError>>;

export function safeFetch<F extends BodyFormat>(
	input: RequestInfo | URL,
	init: Omit<SafeFetchOptions, 'as' | 'schema'> & { as: F },
): Promise<Result<BodyFormatReturnType<F>, FetchError>>;

export async function safeFetch<T>(
	input: RequestInfo | URL,
	init?: SafeFetchOptions<T>,
): Promise<Result<unknown, FetchError>> {
	const url = resolveUrl(input);
	const {
		acceptStatus = defaultAcceptStatus,
		as,
		schema,
		signal: userSignal,
		timeout,
		...requestInit
	} = init ?? {};

	const timeoutSignal =
		timeout !== undefined ? AbortSignal.timeout(timeout) : undefined;
	const signal = composeSignals(timeoutSignal, userSignal ?? undefined);

	let response: Response;
	try {
		response = await fetch(input, { ...requestInit, signal });
	} catch (cause) {
		if (signal?.aborted) {
			const reason: unknown = signal.reason;
			const isTimeout =
				reason instanceof DOMException && reason.name === 'TimeoutError';
			if (isTimeout && timeout !== undefined)
				return Result.err(
					new TimeoutError({
						timeoutMs: timeout,
						url,
					}),
				);

			return Result.err(new AbortError({ url }));
		}

		return Result.err(
			new NetworkError({
				cause,
				url,
			}),
		);
	}

	if (!acceptStatus(response.status))
		return Result.err(
			new HttpError({
				response,
				url,
			}),
		);

	const effectiveAs: BodyFormat | undefined = as ?? (schema ? 'json' : undefined);
	if (effectiveAs === undefined) return Result.ok(response);

	let body: unknown;
	try {
		body = await response[effectiveAs]();
	} catch (cause) {
		return Result.err(
			new ParseError({
				as: effectiveAs,
				cause,
				url,
			}),
		);
	}

	if (schema) {
		try {
			return Result.ok(schema.parse(body));
		} catch (cause) {
			return Result.err(
				new ValidationError({
					cause,
					url,
				}),
			);
		}
	}

	return Result.ok(body);
}

function defaultAcceptStatus(status: number): boolean {
	return status >= 200 && status < 300;
}

function resolveUrl(input: RequestInfo | URL): string {
	if (typeof input === 'string') return input;
	if (input instanceof URL) return input.toString();
	return input.url;
}

function composeSignals(
	a: AbortSignal | undefined,
	b: AbortSignal | undefined,
): AbortSignal | undefined {
	if (a && b) return AbortSignal.any([a, b]);
	return a ?? b;
}
