import { safeJsonParse } from '@nurodev/workers-utils/json';
import type { JsonError } from '@nurodev/workers-utils/json';
import { Result } from 'better-result';
import type { UnhandledException } from 'better-result';

import { SeenIdsSchema } from '#/schemas/seen-ids.schema.ts';
import type { SeenIds } from '#/schemas/seen-ids.schema.ts';

const SEEN_IDS_KEY = 'seen-job-ids';

/**
 * Reads the ids of the roles that were already announced.
 */
export async function readSeenIds(
	state: KVNamespace,
): Promise<Result<SeenIds, JsonError | UnhandledException>> {
	const stored = await Result.tryPromise(async () => state.get(SEEN_IDS_KEY));
	return stored.andThen((text) => safeJsonParse(text ?? '[]', SeenIdsSchema));
}

/**
 * Adds ids to the seen list.
 */
export async function addSeenIds(
	state: KVNamespace,
	ids: ReadonlyArray<string>,
): Promise<Result<void, JsonError | UnhandledException>> {
	const seen = await readSeenIds(state);
	return seen.andThenAsync(async (seenIds) =>
		Result.tryPromise(async () =>
			state.put(SEEN_IDS_KEY, JSON.stringify([...new Set([...seenIds, ...ids])])),
		),
	);
}
