import type { DurableDiscordPresence } from '#/durable-discord-presence.ts';

/**
 * A stub of a new object in `namespace`, under a name no other test uses.
 */
export function createStub<T extends Rpc.DurableObjectBranded | undefined>(
	namespace: DurableObjectNamespace<T>,
): DurableObjectStub<T> {
	return namespace.getByName(crypto.randomUUID());
}

/**
 * Resolves once a call has reached the object and come back.
 */
export async function roundTrip(
	stub: DurableObjectStub<DurableDiscordPresence>,
): Promise<void> {
	await stub.getHealth();
}

/**
 * Stands in for a method of the key-value storage whose call fails.
 */
export function failStorageCall(): never {
	throw new Error('The storage failed');
}
