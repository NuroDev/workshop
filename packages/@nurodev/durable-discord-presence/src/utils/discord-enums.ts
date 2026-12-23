/**
 * The `discord-api-types/v10` enum members this package reads at runtime.
 *
 * `discord-api-types` ships CommonJS, so importing any value from it bundles the whole
 * package into consumers. Mirroring the few members used keeps it a type-only dependency.
 * Each value is typed as the real enum member, and a test checks it against the enum.
 */
/* oxlint-disable typescript/no-unsafe-enum-assignment, typescript/no-unsafe-type-assertion -- Mirrors enum members by value; `__tests__/utils/discord-enums.test.ts` checks them. */
import type {
	ActivityType as DiscordActivityType,
	GatewayCloseCodes as DiscordGatewayCloseCodes,
	GatewayDispatchEvents as DiscordGatewayDispatchEvents,
	GatewayIntentBits as DiscordGatewayIntentBits,
	GatewayOpcodes as DiscordGatewayOpcodes,
} from 'discord-api-types/v10';

export const ActivityType = {
	Competing: 5 satisfies DiscordActivityType.Competing,
	Custom: 4 satisfies DiscordActivityType.Custom,
	Listening: 2 satisfies DiscordActivityType.Listening,
	Playing: 0 satisfies DiscordActivityType.Playing,
	Streaming: 1 satisfies DiscordActivityType.Streaming,
	Watching: 3 satisfies DiscordActivityType.Watching,
} as const;

export const GatewayCloseCodes = {
	AuthenticationFailed: 4_004 satisfies DiscordGatewayCloseCodes.AuthenticationFailed,
	DisallowedIntents: 4_014 satisfies DiscordGatewayCloseCodes.DisallowedIntents,
	InvalidAPIVersion: 4_012 satisfies DiscordGatewayCloseCodes.InvalidAPIVersion,
	InvalidIntents: 4_013 satisfies DiscordGatewayCloseCodes.InvalidIntents,
	InvalidSeq: 4_007 satisfies DiscordGatewayCloseCodes.InvalidSeq,
	InvalidShard: 4_010 satisfies DiscordGatewayCloseCodes.InvalidShard,
	SessionTimedOut: 4_009 satisfies DiscordGatewayCloseCodes.SessionTimedOut,
	ShardingRequired: 4_011 satisfies DiscordGatewayCloseCodes.ShardingRequired,
} as const;

export const GatewayDispatchEvents = {
	GuildCreate: `GUILD_CREATE` as DiscordGatewayDispatchEvents.GuildCreate,
	GuildMemberUpdate:
		`GUILD_MEMBER_UPDATE` as DiscordGatewayDispatchEvents.GuildMemberUpdate,
	PresenceUpdate: `PRESENCE_UPDATE` as DiscordGatewayDispatchEvents.PresenceUpdate,
	Ready: `READY` as DiscordGatewayDispatchEvents.Ready,
	Resumed: `RESUMED` as DiscordGatewayDispatchEvents.Resumed,
} as const;

export const GatewayIntentBits = {
	GuildMembers: 2 satisfies DiscordGatewayIntentBits.GuildMembers,
	GuildPresences: 256 satisfies DiscordGatewayIntentBits.GuildPresences,
	Guilds: 1 satisfies DiscordGatewayIntentBits.Guilds,
} as const;

export const GatewayOpcodes = {
	Dispatch: 0 satisfies DiscordGatewayOpcodes.Dispatch,
	Heartbeat: 1 satisfies DiscordGatewayOpcodes.Heartbeat,
	HeartbeatAck: 11 satisfies DiscordGatewayOpcodes.HeartbeatAck,
	Hello: 10 satisfies DiscordGatewayOpcodes.Hello,
	Identify: 2 satisfies DiscordGatewayOpcodes.Identify,
	InvalidSession: 9 satisfies DiscordGatewayOpcodes.InvalidSession,
	Reconnect: 7 satisfies DiscordGatewayOpcodes.Reconnect,
	Resume: 6 satisfies DiscordGatewayOpcodes.Resume,
} as const;
