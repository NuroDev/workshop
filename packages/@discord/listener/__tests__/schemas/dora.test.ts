import { describe, expect, it } from 'vite-plus/test';

import { DoraPresenceDataSchema, DoraUserSchema } from '#/schemas/dora.ts';

const sampleAsset = {
	height: 128,
	mimeType: 'image/webp',
	url: 'https://cdn.discordapp.com/avatars/123/abc.webp',
	width: 128,
};

describe('DoraUserSchema', () => {
	it('accepts a fully populated user', () => {
		expect(() =>
			DoraUserSchema.parse({
				avatar: sampleAsset,
				id: '123',
				name: 'Test User',
				username: 'test',
			}),
		).not.toThrow();
	});

	it('allows nullable avatar, name, and username', () => {
		expect(() =>
			DoraUserSchema.parse({
				avatar: null,
				id: '123',
				name: null,
				username: null,
			}),
		).not.toThrow();
	});

	it('requires id', () => {
		expect(() =>
			DoraUserSchema.parse({
				avatar: null,
				name: null,
				username: null,
			}),
		).toThrow();
	});
});

describe('DoraPresenceDataSchema', () => {
	const base = {
		activeOn: {
			desktop: true,
			mobile: false,
			web: false,
		},
		activities: [],
		customStatus: null,
		spotify: null,
		status: {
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

	it('accepts minimal valid payload', () => {
		expect(() => DoraPresenceDataSchema.parse(base)).not.toThrow();
	});

	it('accepts a populated Spotify payload', () => {
		expect(() =>
			DoraPresenceDataSchema.parse({
				...base,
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
		).not.toThrow();
	});

	it('rejects a status/message mismatch', () => {
		expect(() =>
			DoraPresenceDataSchema.parse({
				...base,
				status: { code: 'online', message: 'Do Not Disturb' },
			}),
		).toThrow();
	});

	it('rejects non-ISO Spotify timestamps', () => {
		expect(() =>
			DoraPresenceDataSchema.parse({
				...base,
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
		).toThrow();
	});
});
