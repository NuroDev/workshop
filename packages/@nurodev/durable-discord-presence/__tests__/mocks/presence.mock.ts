import { GatewayOpcodes } from 'discord-api-types/v10';

import type { DurableDiscordPresence } from '#/durable-discord-presence.ts';
import { roundTrip } from '#/tests/helpers/durable-object.ts';
import { MockGateway } from '#/tests/mocks/gateway.mock.ts';
import type { MockConnection } from '#/tests/mocks/gateway.mock.ts';

/**
 * Constructs the object on a mock gateway, and resolves once the gateway has identified,
 * so every frame sent after it reaches the object's dispatch handler.
 */
export async function connect(stub: DurableObjectStub<DurableDiscordPresence>): Promise<{
	first: MockConnection;
	gateway: MockGateway;
}> {
	const gateway = new MockGateway(stub);
	await roundTrip(stub);
	const first = await gateway.connection(0);
	await first.received(GatewayOpcodes.Identify);

	return {
		first,
		gateway,
	};
}
