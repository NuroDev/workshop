import { GatewayDispatchEvents, GatewayOpcodes } from 'discord-api-types/v10';
import { describe, expect, it } from 'vite-plus/test';
import {
	ActivitySchema,
	CustomStatusEmojiSchema,
	DispatchPresenceUpdateSchema,
	RawGatewayPayloadSchema,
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
});
