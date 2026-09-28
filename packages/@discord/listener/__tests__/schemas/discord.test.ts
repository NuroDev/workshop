import { GatewayDispatchEvents, GatewayOpcodes } from 'discord-api-types/v10';
import { describe, expect, it } from 'vitest';
import {
	ActivitySchema,
	CustomStatusEmojiSchema,
	DispatchPresenceUpdateSchema,
	isModelledGatewayDispatchEvent,
	ModelledGatewayDispatchEvents,
	RawGatewayPayloadSchema,
	readGatewayEnvelope,
} from '~/schemas/discord';

describe('CustomStatusEmojiSchema', () => {
	it('accepts a well-formed emoji', () => {
		expect(() =>
			CustomStatusEmojiSchema.parse({ animated: false, id: '1', name: 'smile' }),
		).not.toThrow();
	});

	it('rejects a missing id', () => {
		expect(() =>
			CustomStatusEmojiSchema.parse({ animated: false, name: 'smile' }),
		).toThrow();
	});
});

describe('ActivitySchema.Spotify', () => {
	it('requires `spotify:` prefix on large_image', () => {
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
		).toThrow();
	});

	it('accepts a valid Spotify activity', () => {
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
	it('accepts a minimal presence update', () => {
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

	it('rejects unknown status codes', () => {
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

		expect(() => DispatchPresenceUpdateSchema.parse(payload)).toThrow();
	});
});

describe('RawGatewayPayloadSchema', () => {
	it('parses a Hello frame from a raw string', () => {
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

	it('rejects non-JSON strings', () => {
		expect(() => RawGatewayPayloadSchema.parse('{nope')).toThrow();
	});

	it('parses a GUILD_MEMBER_UPDATE whose user has no avatar or global name', () => {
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

	it('rejects a dispatch event the union does not model', () => {
		const raw = JSON.stringify({
			d: { guild_id: 'g' },
			op: GatewayOpcodes.Dispatch,
			s: 3,
			t: 'GUILD_UPDATE',
		});

		expect(() => RawGatewayPayloadSchema.parse(raw)).toThrow();
	});
});

describe('isModelledGatewayDispatchEvent', () => {
	it('accepts every event the dispatch union models', () => {
		for (const event of ModelledGatewayDispatchEvents) {
			expect(isModelledGatewayDispatchEvent(event)).toBe(true);
		}
	});

	it('rejects dispatch events the listener does not model', () => {
		expect(isModelledGatewayDispatchEvent('GUILD_UPDATE')).toBe(false);
		expect(isModelledGatewayDispatchEvent('GUILD_MEMBER_ADD')).toBe(false);
	});
});

describe('readGatewayEnvelope', () => {
	it('reads the envelope of a dispatch event the union rejects', () => {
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

	it('reads the envelope of a control frame', () => {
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

	it('returns `null` for non-JSON or non-string frames', () => {
		expect(readGatewayEnvelope('{nope')).toBeNull();
		expect(readGatewayEnvelope(new ArrayBuffer(0))).toBeNull();
		expect(readGatewayEnvelope(JSON.stringify({ op: 'zero' }))).toBeNull();
	});
});
