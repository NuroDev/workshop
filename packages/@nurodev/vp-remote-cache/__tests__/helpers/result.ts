import type { Result } from 'better-result';

import type { CacheError, ErrorCode } from '#/lib/errors.ts';

/**
 * Reads the code that a `Result` failed with, or `null` when it succeeded.
 */
export function getCode(result: Result<unknown, CacheError>): ErrorCode | null {
	return result.match({
		err: ({ code }) => code,
		ok: () => null,
	});
}
