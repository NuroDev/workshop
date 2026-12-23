import { DurabilitySocket, event } from 'durability/socket';
import type { SocketOutboundEvent } from 'durability/socket';

import type { Presence } from '#/schemas/presence.schema.ts';
import { NoInputSchema } from '#/schemas/socket.schema.ts';

const CHANNEL_PREFIX = 'durable-discord-presence:presence:';

export type PresenceSocket = DurabilitySocket<
	{
		get: {
			handle: () => Presence | null;
			input: typeof NoInputSchema;
		};
	},
	{
		presence: SocketOutboundEvent<Presence>;
	}
>;

/**
 * Creates the socket for one tracked user.
 */
export function createPresenceSocket(
	context: DurableObjectState,
	userId: string,
	getPresence: () => Presence | null,
): PresenceSocket {
	return new DurabilitySocket({
		channel: `${CHANNEL_PREFIX}${userId}`,
		context,
		inbound: {
			get: {
				handle: getPresence,
				input: NoInputSchema,
			},
		},
		outbound: {
			presence: event<Presence>(),
		},
		retention: 1,
	});
}
