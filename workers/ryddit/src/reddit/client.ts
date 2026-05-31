import { safeFetch, type FetchError } from '@result/fetch';
import { Result, TaggedError } from 'better-result';
import { FETCH_HEADERS, REDDIT_BASE } from '~/constants';
import { RedditPostResponseSchema, type RedditPostResponse } from '~/reddit/schema';

const TIMEOUT_MS = 3_000;

/**
 * A `/r/:sub/s/:id` share link did not redirect to a resolvable permalink.
 */
export class ShareLinkError extends TaggedError('ShareLinkError')<{
	message: string;
	url: string;
}>() {
	constructor(args: { url: string }) {
		super({
			message: `Could not resolve share link ${args.url}`,
			url: args.url,
		});
	}
}

/**
 * Fetches and validates a Reddit post-page listing from `path`.
 *
 * The single place v1's unauthenticated transport lives; a Phase-2 OAuth
 * version swaps the base URL/headers and adds a bearer token here, against
 * `oauth.reddit.com`, without touching callers.
 *
 * @param path Reddit path beginning with `/` (without the `?raw_json=1` query).
 *
 * @returns A `Result` with the validated `[postListing, commentListing]`
 *   response, or a {@link FetchError} (network/timeout/HTTP/parse/validation).
 */
function fetchListing(path: string): Promise<Result<RedditPostResponse, FetchError>> {
	const url = new URL(path, REDDIT_BASE);
	url.searchParams.set('raw_json', '1');
	return safeFetch(url, {
		headers: FETCH_HEADERS,
		schema: RedditPostResponseSchema,
		timeout: TIMEOUT_MS,
	});
}

/**
 * Fetches a post by its base-36 id via the `/comments/:id` permalink.
 *
 * @param id36 The post's base-36 id (e.g. `abc123`).
 *
 * @returns A `Result` with the post listing, or a {@link FetchError}.
 */
export function fetchPostById(
	id36: string,
): Promise<Result<RedditPostResponse, FetchError>> {
	return fetchListing(`/comments/${id36}.json`);
}

/**
 * Fetches a post by its subreddit + base-36 id.
 *
 * @param subreddit The subreddit name (without the `r/` prefix).
 * @param id36 The post's base-36 id.
 *
 * @returns A `Result` with the post listing, or a {@link FetchError}.
 */
export function fetchPostByPermalink(
	subreddit: string,
	id36: string,
): Promise<Result<RedditPostResponse, FetchError>> {
	return fetchListing(`/r/${subreddit}/comments/${id36}.json`);
}

/**
 * Resolves a `/r/:sub/s/:id` share link to its canonical permalink by
 * following the redirect manually and reading the `Location` header.
 *
 * @param subreddit The subreddit name (without the `r/` prefix).
 * @param shareId The opaque share id from the `/s/` URL.
 *
 * @returns A `Result` with the resolved permalink URL, a {@link FetchError},
 *   or a {@link ShareLinkError} when no `Location` was returned.
 */
export async function resolveShareLink(
	subreddit: string,
	shareId: string,
): Promise<Result<string, FetchError | ShareLinkError>> {
	const url = new URL(`/r/${subreddit}/s/${shareId}`, REDDIT_BASE);

	const result = await safeFetch(url, {
		acceptStatus: (status) => status >= 200 && status < 400,
		headers: FETCH_HEADERS,
		redirect: 'manual',
		timeout: TIMEOUT_MS,
	});

	if (result.isErr()) return Result.err(result.error);

	const location = result.value.headers.get('location');
	if (!location) return Result.err(new ShareLinkError({ url: url.href }));

	return Result.ok(location);
}
