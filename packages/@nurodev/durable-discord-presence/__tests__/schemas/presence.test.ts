import { describe, it } from 'vite-plus/test';

import { PresenceSchema, PresenceUserSchema } from '#/schemas/presence.schema.ts';
import { expectedPresence } from '#/tests/fixtures/presence.fixture.ts';

const sampleAsset = {
	height: 128,
	mimeType: 'image/webp',
	url: 'https://cdn.discordapp.com/avatars/123/abc.webp',
	width: 128,
};

describe('PresenceUserSchema', () => {
	it('accepts a fully populated user', ({ expect }) => {
		const result = PresenceUserSchema.safeParse({
			avatar: sampleAsset,
			id: '123',
			name: 'Test User',
			username: 'test',
		});

		expect(result.success).toBe(true);
	});

	it('allows nullable avatar, name, and username', ({ expect }) => {
		const result = PresenceUserSchema.safeParse({
			avatar: null,
			id: '123',
			name: null,
			username: null,
		});

		expect(result.success).toBe(true);
	});

	it('requires id', ({ expect }) => {
		const result = PresenceUserSchema.safeParse({
			avatar: null,
			name: null,
			username: null,
		});

		expect(result.success).toBe(false);
	});
});

describe('PresenceSchema', () => {
	const base = expectedPresence('123');

	it('accepts minimal valid payload', ({ expect }) => {
		expect(PresenceSchema.safeParse(base).success).toBe(true);
	});

	it('accepts a populated Spotify payload', ({ expect }) => {
		const result = PresenceSchema.safeParse({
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
		});

		expect(result.success).toBe(true);
	});

	it.for([
		{
			logo: sampleAsset,
			name: 'a logo',
		},
		{
			logo: null,
			name: 'a `null` logo',
		},
	])('accepts a VS Code payload with $name', ({ logo }, { expect }) => {
		const result = PresenceSchema.safeParse({
			...base,
			vscode: {
				file: 'foo.ts',
				logo,
				workspace: 'my-repo',
			},
		});

		expect(result.success).toBe(true);
	});

	it('rejects a status/message mismatch', ({ expect }) => {
		const result = PresenceSchema.safeParse({
			...base,
			status: {
				code: 'online',
				message: 'Do Not Disturb',
			},
		});

		expect(result.success).toBe(false);
	});

	it('rejects non-ISO Spotify timestamps', ({ expect }) => {
		const result = PresenceSchema.safeParse({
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
		});

		expect(result.success).toBe(false);
	});
});
