import { exports } from 'cloudflare:workers';

/**
 * Creates an origin that no other test uses.
 */
export function createUncachedOrigin(): string {
	return `https://${crypto.randomUUID()}.test`;
}

/**
 * Asks the registry for a catalog the way Package Center does, with a `GET` and a query.
 */
export async function getCatalog(
	params: Record<string, string>,
	origin = createUncachedOrigin(),
): Promise<Response> {
	const query = new URLSearchParams(params);
	return exports.default.fetch(`${origin}/?${query.toString()}`);
}
