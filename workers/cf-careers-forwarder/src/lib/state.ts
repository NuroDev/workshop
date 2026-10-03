/**
 * KV key holding every matched role we have already notified about.
 * Guarantees a role is announced at most once.
 */
export const SEEN_KEY = 'seen-job-ids';

/**
 * KV key holding the roles the user pressed **Ignore** on.
 *
 * These are excluded from notifications permanently, even if they keep
 * matching the filter.
 */
export const IGNORED_KEY = 'ignored-job-ids';

/**
 * Loads a KV-backed set of job ids.
 *
 * A missing or malformed value reads as an empty set, so a first run
 * (or a hand-cleared key) is never an error.
 *
 * @param kv - The KV namespace containing the id set.
 * @param key - {@link SEEN_KEY} or {@link IGNORED_KEY}.
 *
 * @returns The stored ids as a `Set`.
 */
export async function loadIds(kv: KVNamespace, key: string): Promise<Set<string>> {
	const raw = await kv.get(key, 'json');
	if (!Array.isArray(raw)) return new Set();
	return new Set(raw.filter((value): value is string => typeof value === 'string'));
}

/**
 * Persists a set of job ids back to KV as a JSON array.
 *
 * @param kv - The KV namespace containing the id set.
 * @param key - {@link SEEN_KEY} or {@link IGNORED_KEY}.
 * @param ids - The ids to store.
 */
export async function saveIds(
	kv: KVNamespace,
	key: string,
	ids: Set<string>,
): Promise<void> {
	await kv.put(key, JSON.stringify([...ids]));
}
