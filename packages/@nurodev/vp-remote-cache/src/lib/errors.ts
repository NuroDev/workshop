import { Result, TaggedError } from 'better-result';

const RETRY_AFTER_SECONDS = 60;

const ERRORS = {
	blob_missing: {
		message: 'Not found',
		status: 404,
	},
	concurrency_limit: {
		message: 'Service unavailable (concurrency_limit)',
		status: 503,
	},
	deadline: {
		message: 'Service unavailable (deadline)',
		status: 503,
	},
	invalid_cache_token: {
		message: 'Invalid credentials',
		status: 401,
	},
	invalid_request: {
		message: 'Invalid request',
		status: 400,
	},
	invalid_token: {
		message: 'Invalid credentials',
		status: 401,
	},
	miss: {
		message: 'Not found',
		status: 404,
	},
	publication_guard: {
		message: 'Service unavailable (publication_guard)',
		status: 503,
	},
	size_limit: {
		message: 'Request too large',
		status: 413,
	},
	unavailable: {
		message: 'Service unavailable (unavailable)',
		status: 503,
	},
	unexpected: {
		message: 'Operation failed',
		status: 500,
	},
	unknown_route: {
		message: 'Not found',
		status: 404,
	},
	unknown_scope: {
		message: 'Not found',
		status: 404,
	},
	write_policy: {
		message: 'Write not permitted',
		status: 403,
	},
} as const satisfies Record<string, { message: string; status: number }>;

export type ErrorCode = keyof typeof ERRORS;

/**
 * The one error of this Worker. Its code decides the response.
 */
export class CacheError extends TaggedError('CacheError')<{
	cause?: unknown;
	code: ErrorCode;
	message: string;
}> {
	constructor(args: { cause?: unknown; code: ErrorCode }) {
		super({
			...args,
			message: ERRORS[args.code].message,
		});
	}
}

/**
 * Builds the failed `Result` for a code.
 */
export function fail(code: ErrorCode): Result<never, CacheError> {
	return Result.err(
		new CacheError({
			code,
		}),
	);
}

/**
 * Runs a platform call that can reject, such as a stream read or an R2 operation.
 *
 * @param code The code that a rejection becomes
 */
export async function attempt<Value>(
	operation: () => Promise<Value>,
	code: ErrorCode = 'unexpected',
): Promise<Result<Value, CacheError>> {
	return Result.tryPromise({
		catch: (cause) =>
			new CacheError({
				cause,
				code,
			}),
		try: operation,
	});
}

/**
 * Turns any failure of a lookup in R2 into `unavailable`, even a `deadline`.
 */
export function toUnavailable(cause: CacheError): CacheError {
	return new CacheError({
		cause,
		code: 'unavailable',
	});
}

/**
 * Builds the response to a failed request.
 */
export function errorResponse(error: CacheError): Response {
	const { message, status } = ERRORS[error.code];
	const headers = new Headers({
		'Cache-Control': 'no-store',
		'Content-Type': 'text/plain; charset=utf-8',
	});
	if (status === 503) {
		headers.set('Retry-After', String(RETRY_AFTER_SECONDS));
	}

	return new Response(message, {
		headers,
		status,
	});
}
