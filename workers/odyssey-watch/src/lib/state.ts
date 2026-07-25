/**
 * KV key holding the performance ids that had seats on the previous run.
 *
 * This is a snapshot, not a history: each run overwrites it with the ids that
 * are available right now, so a performance selling out and reopening later
 * counts as a fresh event.
 */
export const AVAILABLE_KEY = 'available-performance-ids';

/**
 * Loads the previous run's set of available performance ids.
 *
 * A missing or malformed value reads as an empty set, so a first run (or a
 * hand-cleared key) is never an error.
 *
 * @param kv - The `SEAT_STATE` namespace.
 *
 * @returns The stored ids as a `Set`.
 */
export async function loadAvailableIds(kv: KVNamespace): Promise<Set<string>> {
	const raw = await kv.get(AVAILABLE_KEY, 'json');
	if (!Array.isArray(raw)) return new Set();
	return new Set(raw.filter((value): value is string => typeof value === 'string'));
}

/**
 * Replaces the stored set of available performance ids.
 *
 * @param kv - The `SEAT_STATE` namespace.
 * @param ids - The ids that are available as of this run.
 */
export async function saveAvailableIds(
	kv: KVNamespace,
	ids: Iterable<string>,
): Promise<void> {
	await kv.put(AVAILABLE_KEY, JSON.stringify([...ids]));
}
