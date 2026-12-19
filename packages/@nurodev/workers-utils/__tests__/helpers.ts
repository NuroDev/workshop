import type { Result } from 'better-result';
import { z } from 'zod';

export const UserSchema = z.object({
	id: z.string(),
	name: z.string(),
});

export type User = z.infer<typeof UserSchema>;

/**
 * Returns the error of an `Err` result, or `undefined` for an `Ok`, so a test can narrow
 * it with a tagged error's `is` guard.
 */
export function getError<T, E>(result: Result<T, E>): E | undefined {
	return result.match({
		err: (error) => error,
		ok: () => undefined,
	});
}
