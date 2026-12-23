import {
	ActivityType,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import type { z } from 'zod';

import type { ActivitySchema } from '#/schemas/discord.schema.ts';
import type { Status } from '#/schemas/utils.schema.ts';

export const TRACKED_ID = '1';

export const OTHER_TRACKED_ID = '2';

export const UNTRACKED_ID = '9';

interface PresenceUpdateOptions {
	activities?: Array<object>;
	status?: Status;
}

/**
 * The data of a presence update for `userId`, sent on the desktop client.
 */
export function presenceUpdateData(
	userId: string,
	{ activities = [], status = 'online' }: PresenceUpdateOptions = {},
): object {
	return {
		activities,
		client_status: {
			desktop: status,
		},
		status,
		user: {
			id: userId,
		},
	};
}

/**
 * A `PRESENCE_UPDATE` dispatch for `userId`, sent on the desktop client.
 */
export function presenceUpdate(
	userId: string,
	sequence: number,
	options?: PresenceUpdateOptions,
): object {
	return {
		d: presenceUpdateData(userId, options),
		op: GatewayOpcodes.Dispatch,
		s: sequence,
		t: GatewayDispatchEvents.PresenceUpdate,
	};
}

interface GuildCreateOptions {
	members?: Array<unknown>;
	presences?: Array<unknown>;
}

/**
 * A `GUILD_CREATE` dispatch of an available guild, with the given members and presences.
 */
export function guildCreate(
	sequence: number,
	{ members = [], presences = [] }: GuildCreateOptions = {},
): object {
	return {
		d: {
			id: '10',
			members,
			presences,
		},
		op: GatewayOpcodes.Dispatch,
		s: sequence,
		t: GatewayDispatchEvents.GuildCreate,
	};
}

/**
 * A guild member for `userId`, whose user has an avatar and a global name.
 */
export function memberData(userId: string): object {
	return {
		user: {
			avatar: 'abc',
			global_name: 'nuro',
			id: userId,
			username: 'nuro',
		},
	};
}

/**
 * A `GUILD_MEMBER_UPDATE` dispatch for `userId`, whose user has an avatar and a global
 * name.
 */
export function memberUpdate(userId: string, sequence: number): object {
	return {
		d: memberData(userId),
		op: GatewayOpcodes.Dispatch,
		s: sequence,
		t: GatewayDispatchEvents.GuildMemberUpdate,
	};
}

/**
 * A Spotify activity playing `trackId`, whose artwork has the same ID.
 */
export function spotifyActivity(trackId: string): z.input<typeof ActivitySchema.Spotify> {
	return {
		assets: {
			large_image: `spotify:${trackId}`,
			large_text: 'Album',
		},
		created_at: 1,
		details: 'Song',
		flags: 48,
		id: 'spotify:1',
		name: 'Spotify',
		party: {
			id: 'spotify:1',
		},
		state: 'Artist',
		sync_id: trackId,
		timestamps: {
			end: 2_000,
			start: 1_000,
		},
		type: ActivityType.Listening,
	};
}
