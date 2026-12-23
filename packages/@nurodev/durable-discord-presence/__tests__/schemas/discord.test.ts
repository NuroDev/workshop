import {
	ActivityType,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import { describe, it } from 'vite-plus/test';

import {
	ActivitySchema,
	CustomStatusEmojiSchema,
	DispatchPresenceUpdateSchema,
	PresenceUpdateDataSchema,
	RawGatewayPayloadSchema,
	readGatewayEnvelope,
} from '#/schemas/discord.schema.ts';
import type { PresenceUpdateData } from '#/schemas/discord.schema.ts';
import {
	guildCreate,
	presenceUpdate,
	presenceUpdateData,
	spotifyActivity,
} from '#/tests/fixtures/discord.fixture.ts';

function parseActivities(activities: Array<object>): PresenceUpdateData['activities'] {
	return PresenceUpdateDataSchema.parse(
		presenceUpdateData('1', {
			activities,
		}),
	).activities;
}

describe('CustomStatusEmojiSchema', () => {
	it('accepts a well-formed emoji', ({ expect }) => {
		const result = CustomStatusEmojiSchema.safeParse({
			animated: false,
			id: '1',
			name: 'smile',
		});

		expect(result.success).toBe(true);
	});

	it('accepts a custom emoji with no animated flag', ({ expect }) => {
		const result = CustomStatusEmojiSchema.safeParse({
			id: '1',
			name: 'smile',
		});

		expect(result.success).toBe(true);
	});

	it('accepts a unicode emoji, which has only a name', ({ expect }) => {
		const result = CustomStatusEmojiSchema.safeParse({
			name: '🔥',
		});

		expect(result.success).toBe(true);
	});

	it('rejects a missing name', ({ expect }) => {
		const result = CustomStatusEmojiSchema.safeParse({
			animated: false,
			id: '1',
		});

		expect(result.success).toBe(false);
	});
});

describe('ActivitySchema.Spotify', () => {
	it('requires `spotify:` prefix on large_image', ({ expect }) => {
		const result = ActivitySchema.Spotify.safeParse({
			...spotifyActivity('track'),
			assets: {
				large_image: 'not-spotify-prefix',
				large_text: 'Album',
			},
		});

		expect(result.success).toBe(false);
	});

	it('accepts a valid Spotify activity', ({ expect }) => {
		const result = ActivitySchema.Spotify.safeParse(spotifyActivity('track'));

		expect(result.success).toBe(true);
	});
});

describe('PresenceUpdateDataSchema', () => {
	const spotify = spotifyActivity('track');

	it('keeps a Spotify activity in its Spotify shape', ({ expect }) => {
		expect(parseActivities([spotify])).toEqual([spotify]);
	});

	it.for([
		{
			activity: {
				created_at: 0,
				emoji: {
					name: '🔥',
				},
				id: 'custom',
				name: 'Custom Status',
				type: ActivityType.Custom,
			},
			name: 'a custom status with a unicode emoji',
		},
		{
			activity: {
				created_at: 0,
				details: 'Song',
				id: 'apple-music',
				name: 'Apple Music',
				state: 'Artist',
				timestamps: {
					start: 0,
				},
				type: ActivityType.Listening,
			},
			name: 'a Listening activity that is not Spotify',
		},
		{
			activity: {
				created_at: 0,
				id: 'game',
				name: 'Game',
				type: ActivityType.Playing,
			},
			name: 'an activity with no timestamps',
		},
	])('accepts $name', ({ activity }, { expect }) => {
		expect(parseActivities([activity])).toEqual([activity]);
	});

	it('skips an activity of no known shape, and keeps the others', ({ expect }) => {
		const activities = parseActivities([
			{
				id: 'mystery',
				type: 99,
			},
			spotify,
		]);

		expect(activities).toEqual([spotify]);
	});
});

describe('DispatchPresenceUpdateSchema', () => {
	it('accepts a minimal presence update', ({ expect }) => {
		const payload = presenceUpdate('123', 1);

		expect(DispatchPresenceUpdateSchema.safeParse(payload).success).toBe(true);
	});

	it('rejects unknown status codes', ({ expect }) => {
		const payload = {
			d: {
				activities: [],
				client_status: {},
				status: 'invisible',
				user: {
					id: '123',
				},
			},
			op: GatewayOpcodes.Dispatch,
			s: 1,
			t: GatewayDispatchEvents.PresenceUpdate,
		};

		expect(DispatchPresenceUpdateSchema.safeParse(payload).success).toBe(false);
	});
});

describe('RawGatewayPayloadSchema', () => {
	it('parses a Hello frame from a raw string', ({ expect }) => {
		const raw = JSON.stringify({
			d: {
				_trace: [],
				heartbeat_interval: 41_250,
			},
			op: GatewayOpcodes.Hello,
			s: null,
			t: null,
		});

		const parsed = RawGatewayPayloadSchema.parse(raw);
		expect(parsed.op).toBe(GatewayOpcodes.Hello);
	});

	it('rejects non-JSON strings', ({ expect }) => {
		expect(RawGatewayPayloadSchema.safeParse('{nope').success).toBe(false);
	});

	it('parses a GUILD_MEMBER_UPDATE whose user has no avatar or global name', ({
		expect,
	}) => {
		const raw = JSON.stringify({
			d: {
				guild_id: 'g',
				joined_at: '2026-01-01T00:00:00Z',
				roles: [],
				user: {
					avatar: null,
					discriminator: '0',
					global_name: null,
					id: '42',
					username: 'test',
				},
			},
			op: GatewayOpcodes.Dispatch,
			s: 2,
			t: GatewayDispatchEvents.GuildMemberUpdate,
		});

		const parsed = RawGatewayPayloadSchema.parse(raw);
		expect(parsed).toMatchObject({
			op: GatewayOpcodes.Dispatch,
			t: GatewayDispatchEvents.GuildMemberUpdate,
		});
	});

	it('parses a GUILD_CREATE, keeping each member and presence whole', ({ expect }) => {
		const member = {
			joined_at: '2026-01-01T00:00:00Z',
			roles: [],
			user: {
				avatar: null,
				global_name: null,
				id: '42',
				username: 'test',
			},
		};
		const presence = {
			guild_id: 'g',
			status: 'invisible',
			user: {
				id: '42',
			},
		};

		const parsed = RawGatewayPayloadSchema.parse(
			JSON.stringify(
				guildCreate(2, {
					members: [member],
					presences: [presence],
				}),
			),
		);
		expect(parsed).toEqual(
			guildCreate(2, {
				members: [member],
				presences: [presence],
			}),
		);
	});

	it('parses a GUILD_CREATE of an unavailable guild as one with no members or presences', ({
		expect,
	}) => {
		const parsed = RawGatewayPayloadSchema.parse(
			JSON.stringify({
				d: {
					id: '10',
					unavailable: true,
				},
				op: GatewayOpcodes.Dispatch,
				s: 2,
				t: GatewayDispatchEvents.GuildCreate,
			}),
		);

		expect(parsed).toEqual(guildCreate(2));
	});

	it('drops a GUILD_CREATE member or presence with no readable user ID, and keeps the rest', ({
		expect,
	}) => {
		const unreadable = [
			{
				nick: 'no user',
			},
			{
				user: {},
			},
			{
				user: {
					id: 42,
				},
			},
			'member',
		];
		const member = {
			user: {
				id: '42',
			},
		};

		const parsed = RawGatewayPayloadSchema.parse(
			JSON.stringify(
				guildCreate(2, {
					members: [...unreadable, member],
					presences: [...unreadable, member],
				}),
			),
		);
		expect(parsed).toEqual(
			guildCreate(2, {
				members: [member],
				presences: [member],
			}),
		);
	});

	it('rejects a dispatch event the union does not model', ({ expect }) => {
		const raw = JSON.stringify({
			d: {
				guild_id: 'g',
			},
			op: GatewayOpcodes.Dispatch,
			s: 3,
			t: 'GUILD_UPDATE',
		});

		expect(RawGatewayPayloadSchema.safeParse(raw).success).toBe(false);
	});

	it('parses a RECONNECT frame, whose `s` is `null`', ({ expect }) => {
		const parsed = RawGatewayPayloadSchema.parse(
			JSON.stringify({
				d: null,
				op: GatewayOpcodes.Reconnect,
				s: null,
				t: null,
			}),
		);

		expect(parsed.op).toBe(GatewayOpcodes.Reconnect);
	});

	it('parses an INVALID_SESSION frame whose session is resumable', ({ expect }) => {
		const parsed = RawGatewayPayloadSchema.parse(
			JSON.stringify({
				d: true,
				op: GatewayOpcodes.InvalidSession,
				s: null,
				t: null,
			}),
		);

		expect(parsed.op).toBe(GatewayOpcodes.InvalidSession);
	});

	it('rejects a modelled event whose shape the union does not model', ({ expect }) => {
		const raw = JSON.stringify({
			d: {
				activities: [],
				client_status: {},
				status: 'online',
			},
			op: GatewayOpcodes.Dispatch,
			s: 4,
			t: GatewayDispatchEvents.PresenceUpdate,
		});

		expect(RawGatewayPayloadSchema.safeParse(raw).success).toBe(false);
		expect(readGatewayEnvelope(raw)).toMatchObject({
			op: GatewayOpcodes.Dispatch,
			s: 4,
			t: GatewayDispatchEvents.PresenceUpdate,
		});
	});
});

describe('readGatewayEnvelope', () => {
	it('reads the envelope of a dispatch event the union rejects', ({ expect }) => {
		const raw = JSON.stringify({
			d: {
				guild_id: 'g',
			},
			op: GatewayOpcodes.Dispatch,
			s: 7,
			t: 'GUILD_UPDATE',
		});

		expect(readGatewayEnvelope(raw)).toEqual({
			op: GatewayOpcodes.Dispatch,
			s: 7,
			t: 'GUILD_UPDATE',
		});
	});

	it('reads the envelope of a HEARTBEAT frame', ({ expect }) => {
		const raw = JSON.stringify({
			d: 1,
			op: GatewayOpcodes.Heartbeat,
			s: null,
			t: null,
		});

		expect(readGatewayEnvelope(raw)).toMatchObject({
			op: GatewayOpcodes.Heartbeat,
			s: null,
			t: null,
		});
	});

	it('reads the envelope of a RECONNECT frame', ({ expect }) => {
		const raw = JSON.stringify({
			d: null,
			op: GatewayOpcodes.Reconnect,
			s: null,
			t: null,
		});

		expect(readGatewayEnvelope(raw)).toMatchObject({
			op: GatewayOpcodes.Reconnect,
			s: null,
			t: null,
		});
	});

	it('returns `null` for non-JSON or non-string frames', ({ expect }) => {
		expect(readGatewayEnvelope('{nope')).toBeNull();
		expect(readGatewayEnvelope(new ArrayBuffer(0))).toBeNull();
		expect(
			readGatewayEnvelope(
				JSON.stringify({
					op: 'zero',
				}),
			),
		).toBeNull();
	});
});
