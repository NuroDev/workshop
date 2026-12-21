/**
 * A stub of a new object in `namespace`, under a name no other test uses.
 */
export function createStub<T extends Rpc.DurableObjectBranded | undefined>(
	namespace: DurableObjectNamespace<T>,
): DurableObjectStub<T> {
	return namespace.getByName(crypto.randomUUID());
}
