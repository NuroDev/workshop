import { GatewayDispatchEvents, GatewayOpcodes } from 'discord-api-types/v10';
import { describe, it } from 'vite-plus/test';
import { ZodError } from 'zod';

import {
	ActivitySchema,
	CustomStatusEmojiSchema,
	DispatchPresenceUpdateSchema,
	GatewayResponseSchema,
	RawGatewayPayloadSchema,
	readGatewayEnvelope,
} from '#/schemas/discord.ts';

describe('GatewayResponseSchema', () => {
	it('accepts a response with a gateway URL', ({ expect }) => {
		expect(GatewayResponseSchema.parse({ url: 'wss://gateway.discord.gg' })).toEqual({
			url: 'wss://gateway.discord.gg',
		});
	});

	it('rejects a response with no URL', ({ expect }) => {
		expect(() => GatewayResponseSchema.parse({})).toThrow(ZodError);
	});
});

describe('CustomStatusEmojiSchema', () => {
	it('accepts a well-formed emoji', ({ expect }) => {
		expect(() =>
			CustomStatusEmojiSchema.parse({ animated: false, id: '1', name: 'smile' }),
		).not.toThrow();
	});

	it('rejects a missing id', ({ expect }) => {
		expect(() =>
			CustomStatusEmojiSchema.parse({ animated: false, name: 'smile' }),
		).toThrow(ZodError);
	});
});

describe('ActivitySchema.Spotify', () => {
	it('requires `spotify:` prefix on large_image', ({ expect }) => {
		expect(() =>
			ActivitySchema.Spotify.parse({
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
			}),
		).toThrow(ZodError);
	});

	it('accepts a valid Spotify activity', ({ expect }) => {
		expect(() =>
			ActivitySchema.Spotify.parse({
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
			}),
		).not.toThrow();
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

		expect(() => DispatchPresenceUpdateSchema.parse(payload)).not.toThrow();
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

		expect(() => DispatchPresenceUpdateSchema.parse(payload)).toThrow(ZodError);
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
		expect(() => RawGatewayPayloadSchema.parse('{nope')).toThrow(ZodError);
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

		expect(() => RawGatewayPayloadSchema.parse(raw)).toThrow(ZodError);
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

		expect(() => RawGatewayPayloadSchema.parse(raw)).toThrow(ZodError);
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

	it('reads the envelope of a heartbeat frame', ({ expect }) => {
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

	it('reads the envelope of a reconnect frame', ({ expect }) => {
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
