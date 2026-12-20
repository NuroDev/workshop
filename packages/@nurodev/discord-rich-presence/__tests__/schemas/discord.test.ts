import { GatewayDispatchEvents, GatewayOpcodes } from 'discord-api-types/v10';
import { describe, it } from 'vite-plus/test';

import {
	ActivitySchema,
	CustomStatusEmojiSchema,
	DispatchPresenceUpdateSchema,
	RawGatewayPayloadSchema,
	readGatewayEnvelope,
} from '#/schemas/discord.ts';

describe('CustomStatusEmojiSchema', () => {
	it('accepts a well-formed emoji', ({ expect }) => {
		const result = CustomStatusEmojiSchema.safeParse({
			animated: false,
			id: '1',
			name: 'smile',
		});

		expect(result.success).toBe(true);
	});

	it('rejects a missing id', ({ expect }) => {
		const result = CustomStatusEmojiSchema.safeParse({
			animated: false,
			name: 'smile',
		});

		expect(result.success).toBe(false);
	});
});

describe('ActivitySchema.Spotify', () => {
	it('requires `spotify:` prefix on large_image', ({ expect }) => {
		const result = ActivitySchema.Spotify.safeParse({
			assets: {
				large_image: 'not-spotify-prefix',
				large_text: 'Album',
			},
			created_at: 0,
			details: 'Song',
			flags: 48,
			id: 'spotify:1',
			name: 'Spotify',
			party: {
				id: 'spotify:party123',
			},
			state: 'Artist',
			sync_id: 'sync',
			timestamps: {
				end: 1,
				start: 0,
			},
			type: 2,
		});

		expect(result.success).toBe(false);
	});

	it('accepts a valid Spotify activity', ({ expect }) => {
		const result = ActivitySchema.Spotify.safeParse({
			assets: {
				large_image: 'spotify:abcdef',
				large_text: 'Album',
			},
			created_at: 0,
			details: 'Song',
			flags: 48,
			id: 'spotify:1',
			name: 'Spotify',
			party: {
				id: 'spotify:party123',
			},
			state: 'Artist',
			sync_id: 'sync',
			timestamps: {
				end: 1,
				start: 0,
			},
			type: 2,
		});

		expect(result.success).toBe(true);
	});
});

describe('DispatchPresenceUpdateSchema', () => {
	it('accepts a minimal presence update', ({ expect }) => {
		const payload = {
			d: {
				activities: [],
				client_status: {
					desktop: 'online',
				},
				status: 'online',
				user: {
					id: '123',
				},
			},
			op: GatewayOpcodes.Dispatch,
			s: 1,
			t: GatewayDispatchEvents.PresenceUpdate,
		};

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

	it('rejects a dispatch event the union does not model', ({ expect }) => {
		const raw = JSON.stringify({
			d: { guild_id: 'g' },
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
		// A non-Spotify `Listening` activity (type 2) is not modelled, so the
		// strict union rejects the frame; `readGatewayEnvelope` still reads it.
		const raw = JSON.stringify({
			d: {
				activities: [{ created_at: 1, id: 'app', name: 'Some App', type: 2 }],
				client_status: {},
				status: 'online',
				user: { id: '1' },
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
			d: { guild_id: 'g' },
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
		expect(readGatewayEnvelope(JSON.stringify({ op: 'zero' }))).toBeNull();
	});
});
