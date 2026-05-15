import type { BrandResponse } from '~/lib/types';

const CACHE_VERSION = 'v1';
const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24h

/**
 * KV key namespace for a cached brand. The version segment lets us invalidate
 * every entry by bumping the constant when the response shape changes.
 *
 * @param domain - Canonical domain.
 */
function key(domain: string): string {
	return `brand:${CACHE_VERSION}:${domain}`;
}

/** Envelope for the KV-stored payload — adds a write timestamp for SWR. */
export interface CachedBrand {
	cachedAt: string;
	value: BrandResponse;
}

/**
 * Fetch a cached brand profile by canonical domain.
 *
 * @param kv - The brandbear `CACHE` namespace.
 * @param domain - Canonical domain (caller must canonicalise first).
 *
 * @returns The envelope, or `null` on miss / TTL expiry.
 */
export async function getCached(
	kv: KVNamespace,
	domain: string,
): Promise<CachedBrand | null> {
	return await kv.get<CachedBrand>(key(domain), 'json');
}

/**
 * Write a brand profile to the hot cache.
 *
 * @param kv - The brandbear `CACHE` namespace.
 * @param domain - Canonical domain.
 * @param value - Brand profile to cache.
 * @param ttlSeconds - TTL in seconds; defaults to 24h.
 */
export async function putCached(
	kv: KVNamespace,
	domain: string,
	value: BrandResponse,
	ttlSeconds: number = DEFAULT_TTL_SECONDS,
): Promise<void> {
	const payload: CachedBrand = {
		cachedAt: new Date().toISOString(),
		value,
	};
	await kv.put(key(domain), JSON.stringify(payload), {
		expirationTtl: ttlSeconds,
	});
}

/**
 * Invalidate the cached entry for a domain, e.g. on forced refresh.
 *
 * @param kv - The brandbear `CACHE` namespace.
 * @param domain - Canonical domain.
 */
export async function deleteCached(kv: KVNamespace, domain: string): Promise<void> {
	await kv.delete(key(domain));
}
