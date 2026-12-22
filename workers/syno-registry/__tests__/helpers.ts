import { exports } from 'cloudflare:workers';

/**
 * Creates an origin that no other test uses. The registry caches digests under the origin
 * of the request, and the cache outlives a test.
 */
export function createOrigin(): string {
	return `https://${crypto.randomUUID()}.test`;
}

/**
 * Asks the Worker for a catalog the way Package Center does, with a `GET` and a query.
 */
export async function getCatalog(
	params: Record<string, string>,
	origin = createOrigin(),
): Promise<Response> {
	const query = new URLSearchParams(params);
	return exports.default.fetch(`${origin}/?${query.toString()}`);
}
