import { safeJsonParse } from '@nurodev/workers-utils/json';
import type { JsonError } from '@nurodev/workers-utils/json';
import { Result } from 'better-result';
import type { UnhandledException } from 'better-result';

import { TrackedReleasesSchema } from '#/schemas/tracked-release.schema.ts';
import type { TrackedRelease } from '#/schemas/tracked-release.schema.ts';

const TRACKED_RELEASES_KEY = 'tracked-releases';

/**
 * Reads the releases that were announced as staged and have no announced outcome yet.
 */
export async function readTrackedReleases(
	state: KVNamespace,
): Promise<Result<Array<TrackedRelease>, JsonError | UnhandledException>> {
	const stored = await Result.tryPromise(async () => state.get(TRACKED_RELEASES_KEY));
	return stored.andThen((text) => safeJsonParse(text ?? '[]', TrackedReleasesSchema));
}

/**
 * Replaces the tracked list.
 */
export async function writeTrackedReleases(
	state: KVNamespace,
	tracked: ReadonlyArray<TrackedRelease>,
): Promise<Result<void, UnhandledException>> {
	return Result.tryPromise(async () =>
		state.put(TRACKED_RELEASES_KEY, JSON.stringify(tracked)),
	);
}
