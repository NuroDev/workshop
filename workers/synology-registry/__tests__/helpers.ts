import { createRegistry } from '@nurodev/synology-registry';
import type { RegistryPackage } from '@nurodev/synology-registry';
import { createExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

/**
 * Anything that answers a URL the way the Worker does: the Worker itself, or a registry
 * of one entry.
 */
export interface Registry {
	fetch: (url: string) => Promise<Response>;
}

/**
 * Creates an origin that no other test uses.
 */
export function createUncachedOrigin(): string {
	return `https://${crypto.randomUUID()}.test`;
}

/**
 * Serves `pkg` from a registry of its own, so its tests need no mock of another entry.
 */
export function createRegistryOf(pkg: RegistryPackage): Registry {
	const { fetch } = createRegistry({
		packages: [pkg],
	});
	if (fetch === undefined) {
		throw new Error('The registry has no fetch handler');
	}

	return {
		fetch: async (url) => fetch(new Request(url), env, createExecutionContext()),
	};
}

/**
 * Asks `registry` for a catalog the way Package Center does, with a `GET` and a query.
 */
export async function getCatalog(
	registry: Registry,
	params: Record<string, string>,
	origin = createUncachedOrigin(),
): Promise<Response> {
	const query = new URLSearchParams(params);
	return registry.fetch(`${origin}/?${query.toString()}`);
}
