import { DurabilitySocket, event } from 'durability/socket';
import type { SocketOutboundEvent } from 'durability/socket';

import type { Presence } from '#/schemas/presence.ts';
import { NoInputSchema } from '#/schemas/socket.ts';

// Partitions each user's events and connections from those of other users and of the
// owning object.
const CHANNEL_PREFIX = 'discord-rich-presence:presence:';

/**
 * The socket that serves one tracked user's presence: the `get` call returns the stored
 * snapshot, and the `presence` event carries each update.
 */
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
 * Creates the socket for one tracked user. Its channel derives from the user ID, so an
 * update reaches only the connections that the same user's socket accepted. It keeps only
 * the latest update for replay, since each update is a whole snapshot.
 *
 * @param context The state of the owning Durable Object
 * @param userId The Discord user ID the socket serves
 * @param getPresence Reads the user's stored snapshot
 * @returns The user's socket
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
