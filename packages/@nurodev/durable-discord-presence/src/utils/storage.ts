import { DurableKVStorageError } from '@nurodev/workers-utils/durable-kv';
import type { DurableKVError } from '@nurodev/workers-utils/durable-kv';
import { panic } from 'better-result';
import type { Result } from 'better-result';

/**
 * Returns the outcome of a storage operation. A stored value that is no longer valid
 * reads as `undefined`, as a missing one does.
 *
 * Panics when the storage call itself failed, because an alarm is retried only when it
 * rejects.
 */
export function panicOnStorageError<T>(result: Result<T, DurableKVError>): T | undefined {
	if (result.isErr() && DurableKVStorageError.is(result.error)) {
		panic(result.error.message, result.error);
	}

	return result.unwrapOr(undefined);
}
