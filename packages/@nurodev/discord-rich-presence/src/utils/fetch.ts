import { Result } from 'better-result';

/**
 * Fetches a URL and reads its body, without throwing.
 *
 * @param url The URL to fetch
 * @param read Reads the body of a successful response
 * @returns The body, or the error from a failed request, a non-2xx status, or a failed
 *   read
 */
export async function fetchBody<T>(
	url: string,
	read: (response: Response) => Promise<T>,
): Promise<Result<T, unknown>> {
	const outcome = await Result.tryPromise({
		catch: (cause) => cause,
		try: async (): Promise<Result<T, unknown>> => {
			const response = await fetch(url);
			if (!response.ok) {
				// oxlint-disable-next-line nurodev/result/prefer-tagged-errors -- TODO(@nurodev): Replace with a tagged HTTP error. Callers read this error as `unknown` today.
				return Result.err(new Error(`HTTP ${response.status} from ${url}`));
			}

			const value = await read(response);
			return Result.ok(value);
		},
	});

	return outcome.andThen((result) => result);
}
