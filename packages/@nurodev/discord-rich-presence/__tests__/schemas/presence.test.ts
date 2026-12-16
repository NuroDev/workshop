import { describe, it } from 'vite-plus/test';
import { ZodError } from 'zod';

import { RichPresenceDataSchema, RichPresenceUserSchema } from '#/schemas/presence.ts';
import type { RichPresenceData } from '#/schemas/presence.ts';

const sampleAsset = {
	height: 128,
	mimeType: 'image/webp',
	url: 'https://cdn.discordapp.com/avatars/123/abc.webp',
	width: 128,
};

describe('RichPresenceUserSchema', () => {
	it('accepts a fully populated user', ({ expect }) => {
		expect(() =>
			RichPresenceUserSchema.parse({
				avatar: sampleAsset,
				id: '123',
				name: 'Test User',
				username: 'test',
			}),
		).not.toThrow();
	});

	it('allows nullable avatar, name, and username', ({ expect }) => {
		expect(() =>
			RichPresenceUserSchema.parse({
				avatar: null,
				id: '123',
				name: null,
				username: null,
			}),
		).not.toThrow();
	});

	it('requires id', ({ expect }) => {
		expect(() =>
			RichPresenceUserSchema.parse({
				avatar: null,
				name: null,
				username: null,
			}),
		).toThrow(ZodError);
	});
});

/**
 * A presence whose `spotify` and `status` may be invalid
 */
interface PresenceInput extends Omit<RichPresenceData, 'spotify' | 'status'> {
	spotify: unknown;
	status: unknown;
}

function createPresence(
	overrides: Partial<Pick<PresenceInput, 'spotify' | 'status'>> = {},
): PresenceInput {
	return {
		activeOn: {
			desktop: true,
			mobile: false,
			web: false,
		},
		activities: [],
		customStatus: null,
		spotify: overrides.spotify ?? null,
		status: overrides.status ?? {
			code: 'online',
			message: 'Online',
		},
		user: {
			avatar: null,
			id: '123',
			name: null,
			username: null,
		},
		vscode: null,
	};
}

describe('RichPresenceDataSchema', () => {
	it('accepts minimal valid payload', ({ expect }) => {
		expect(() => RichPresenceDataSchema.parse(createPresence())).not.toThrow();
	});

	it('accepts a populated Spotify payload', ({ expect }) => {
		expect(() =>
			RichPresenceDataSchema.parse(
				createPresence({
					spotify: {
						album: 'Nevermind',
						artist: 'Nirvana',
						artwork: sampleAsset,
						song: 'Come as You Are',
						timestamps: {
							end: '2026-01-01T00:03:00.000Z',
							start: '2026-01-01T00:00:00.000Z',
						},
						trackId: 'track-xyz',
					},
				}),
			),
		).not.toThrow();
	});

	it('rejects a status/message mismatch', ({ expect }) => {
		expect(() =>
			RichPresenceDataSchema.parse(
				createPresence({
					status: { code: 'online', message: 'Do Not Disturb' },
				}),
			),
		).toThrow(ZodError);
	});

	it('rejects non-ISO Spotify timestamps', ({ expect }) => {
		expect(() =>
			RichPresenceDataSchema.parse(
				createPresence({
					spotify: {
						album: 'Nevermind',
						artist: 'Nirvana',
						artwork: sampleAsset,
						song: 'Come as You Are',
						timestamps: {
							end: 1_234,
							start: 5_678,
						},
						trackId: 'track-xyz',
					},
				}),
			),
		).toThrow(ZodError);
	});
});
