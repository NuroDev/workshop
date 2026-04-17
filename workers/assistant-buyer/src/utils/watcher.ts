/**
 * Helpers for talking to the ProductWatcher DO namespace from outside the DO.
 * Cron reconciler + manual-trigger admin endpoints both use these.
 */

export function watcherStub(
	namespace: DurableObjectNamespace,
	productId: string,
): DurableObjectStub {
	return namespace.get(namespace.idFromName(productId));
}

export async function startWatcher(
	namespace: DurableObjectNamespace,
	productId: string,
): Promise<void> {
	const stub = watcherStub(namespace, productId);
	await stub.fetch(`https://watcher/start?id=${encodeURIComponent(productId)}`);
}

export async function stopWatcher(
	namespace: DurableObjectNamespace,
	productId: string,
): Promise<void> {
	const stub = watcherStub(namespace, productId);
	await stub.fetch(`https://watcher/stop?id=${encodeURIComponent(productId)}`);
}

export async function tickWatcher(
	namespace: DurableObjectNamespace,
	productId: string,
): Promise<void> {
	const stub = watcherStub(namespace, productId);
	await stub.fetch(`https://watcher/tick?id=${encodeURIComponent(productId)}`);
}
