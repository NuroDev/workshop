import { Result } from 'better-result';

import { attempt, fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';

/**
 * Checks the shared token that every request must carry. It takes the same time wherever
 * the two tokens differ.
 */
export async function checkCacheToken(
	given: string | undefined,
	expected: string,
): Promise<Result<void, CacheError>> {
	if (!given || !expected) return fail('invalid_cache_token');

	const digests = await attempt(async () =>
		Promise.all([digest(given), digest(expected)]),
	);
	return digests.andThen(([givenDigest, expectedDigest]) =>
		crypto.subtle.timingSafeEqual(givenDigest, expectedDigest)
			? Result.ok()
			: fail('invalid_cache_token'),
	);
}

/**
 * Hashes a token, so that both sides of the comparison have the same length.
 */
async function digest(token: string): Promise<ArrayBuffer> {
	return crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
}
