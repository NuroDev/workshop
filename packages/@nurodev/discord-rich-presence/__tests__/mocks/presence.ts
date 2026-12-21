import { GatewayDispatchEvents, GatewayOpcodes } from 'discord-api-types/v10';

import type { DiscordRichPresence } from '#/discord-rich-presence.ts';
import type { Presence } from '#/schemas/presence.ts';
import { MockGateway } from '#/tests/mocks/gateway.ts';
import type { MockConnection } from '#/tests/mocks/gateway.ts';

const READABLE_STATUS = {
	dnd: 'Do Not Disturb',
	idle: 'Idle',
	online: 'Online',
} as const;

/**
 * A status a presence update can carry.
 */
export type Status = keyof typeof READABLE_STATUS;

/**
 * Constructs the object on a mock gateway, and resolves once the gateway has identified,
 * so every frame sent after it reaches the object's dispatch handler.
 */
export async function connect(stub: DurableObjectStub<DiscordRichPresence>): Promise<{
	first: MockConnection;
	gateway: MockGateway;
}> {
	const gateway = new MockGateway(stub);
	await stub.getHealth();
	const first = await gateway.connection(0);
	await first.received(GatewayOpcodes.Identify);

	return {
		first,
		gateway,
	};
}

/**
 * A `PRESENCE_UPDATE` dispatch for `userId`, sent on the desktop client.
 */
export function presenceUpdate(
	userId: string,
	sequence: number,
	{
		activities = [],
		status = 'online',
	}: {
		activities?: Array<object>;
		status?: Status;
	} = {},
): object {
	return {
		d: {
			activities,
			client_status: {
				desktop: status,
			},
			status,
			user: {
				id: userId,
			},
		},
		op: GatewayOpcodes.Dispatch,
		s: sequence,
		t: GatewayDispatchEvents.PresenceUpdate,
	};
}

/**
 * The presence of an update with no activities and no stored profile.
 */
export function expectedPresence(userId: string, status: Status = 'online'): Presence {
	return {
		activeOn: {
			desktop: true,
			mobile: false,
			web: false,
		},
		activities: [],
		customStatus: null,
		spotify: null,
		status: {
			code: status,
			message: READABLE_STATUS[status],
		},
		user: {
			avatar: null,
			id: userId,
			name: null,
			username: null,
		},
		vscode: null,
	};
}
