import { ActivityType } from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { describe, it } from 'vite-plus/test';

import {
	GuildMemberUpdateDataSchema,
	PresenceUpdateDataSchema,
} from '#/schemas/discord.schema.ts';
import type {
	GuildMemberUpdateData,
	PresenceUpdateData,
} from '#/schemas/discord.schema.ts';
import { PresenceSchema } from '#/schemas/presence.schema.ts';
import { presenceUpdateData, spotifyActivity } from '#/tests/fixtures/discord.fixture.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import {
	transformGuildMemberUpdate,
	transformPresenceUpdate,
} from '#/utils/transformers.ts';

function createPresenceUpdate(
	activities: PresenceUpdateData['activities'],
): PresenceUpdateData {
	return PresenceUpdateDataSchema.parse(
		presenceUpdateData('42', {
			activities,
		}),
	);
}

describe('transformPresenceUpdate', () => {
	const baseData = PresenceUpdateDataSchema.parse(presenceUpdateData('42'));

	it('maps `status` to readable message', async ({ expect }) => {
		const result = await transformPresenceUpdate(baseData);
		expect(result.status).toEqual({
			code: 'online',
			message: 'Online',
		});
	});

	it('reports active platforms from `client_status`', async ({ expect }) => {
		const result = await transformPresenceUpdate(
			PresenceUpdateDataSchema.parse({
				...baseData,
				client_status: {
					desktop: 'online',
					mobile: 'dnd',
				},
			}),
		);

		expect(result.activeOn).toEqual({
			desktop: true,
			mobile: true,
			web: false,
		});
	});

	it('includes user info from the optional user arg', async ({ expect }) => {
		const result = await transformPresenceUpdate(baseData, {
			avatar: {
				height: 128,
				mimeType: 'image/webp',
				url: 'https://example.com/a.webp',
				width: 128,
			},
			id: '42',
			name: 'Test',
			username: 'test',
		});

		expect(result.user).toMatchObject({
			id: '42',
			name: 'Test',
			username: 'test',
		});
	});

	it('extracts Spotify activity', async ({ expect }) => {
		server.use(
			http.get('https://i.scdn.co/image/*', () =>
				HttpResponse.arrayBuffer(new ArrayBuffer(32)),
			),
		);

		const data = createPresenceUpdate([
			{
				...spotifyActivity('trackid'),
				assets: {
					large_image: 'spotify:abc',
					large_text: 'Album',
				},
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.spotify).toMatchObject({
			album: 'Album',
			artist: 'Artist',
			artwork: {
				url: 'https://i.scdn.co/image/abc',
			},
			song: 'Song',
			trackId: 'trackid',
		});
		expect(result.spotify?.timestamps.start).toBe(new Date(1_000).toISOString());
		expect(result.spotify?.timestamps.end).toBe(new Date(2_000).toISOString());
		expect(PresenceSchema.safeParse(result).success).toBe(true);
	});

	it('extracts custom status emoji', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				created_at: 0,
				emoji: {
					animated: true,
					id: 'emoji-id',
					name: 'smile',
				},
				id: 'custom',
				name: 'Custom Status',
				type: ActivityType.Custom,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.customStatus).toMatchObject({
			animated: true,
			id: 'emoji-id',
			name: 'smile',
		});
		expect(result.customStatus?.asset.url).toContain('animated=true');
		expect(result.customStatus?.asset.url).toContain('emoji-id.webp');
	});

	it('leaves the animated flag off a static emoji URL', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				created_at: 0,
				emoji: {
					animated: false,
					id: 'emoji-id',
					name: 'smile',
				},
				id: 'custom',
				name: 'Custom Status',
				type: ActivityType.Custom,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.customStatus?.asset.url).toBe(
			'https://cdn.discordapp.com/emojis/emoji-id.webp',
		);
	});

	it('reads a custom emoji with no animated flag as static', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				created_at: 0,
				emoji: {
					id: 'emoji-id',
					name: 'smile',
				},
				id: 'custom',
				name: 'Custom Status',
				type: ActivityType.Custom,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.customStatus).toEqual({
			animated: false,
			asset: {
				height: 128,
				mimeType: 'image/webp',
				url: 'https://cdn.discordapp.com/emojis/emoji-id.webp',
				width: 128,
			},
			id: 'emoji-id',
			name: 'smile',
		});
		expect(PresenceSchema.safeParse(result).success).toBe(true);
	});

	it.for([
		{
			emoji: {
				name: '🔥',
			},
			name: 'no id',
		},
		{
			emoji: {
				id: null,
				name: '🔥',
			},
			name: 'a `null` id',
		},
	])(
		'has no custom status for a unicode emoji with $name',
		async ({ emoji }, { expect }) => {
			const data = createPresenceUpdate([
				{
					created_at: 0,
					emoji,
					id: 'custom',
					name: 'Custom Status',
					type: ActivityType.Custom,
				},
			]);

			const result = await transformPresenceUpdate(data);
			expect(result.customStatus).toBeNull();
			expect(PresenceSchema.safeParse(result).success).toBe(true);
		},
	);

	it('has no custom status when the status has no emoji', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				created_at: 0,
				id: 'custom',
				name: 'Custom Status',
				type: ActivityType.Custom,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.customStatus).toBeNull();
		expect(PresenceSchema.safeParse(result).success).toBe(true);
	});

	it('extracts VS Code activity via `application_id`', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				application_id: '383226320970055681',
				assets: {
					large_image: 'vscode-logo',
				},
				created_at: 0,
				details: 'Editing foo.ts',
				id: 'vscode',
				name: 'Visual Studio Code',
				state: 'Workspace: my-repo',
				timestamps: {},
				type: ActivityType.Playing,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.vscode).toEqual({
			file: 'foo.ts',
			logo: {
				height: 128,
				mimeType: 'image/webp',
				url: 'https://cdn.discordapp.com/app-assets/383226320970055681/vscode-logo.webp',
				width: 128,
			},
			workspace: 'my-repo',
		});
		expect(PresenceSchema.safeParse(result).success).toBe(true);
	});

	it('returns a `null` VS Code logo without a large image', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				application_id: '383226320970055681',
				assets: {
					large_text: 'Visual Studio Code',
				},
				created_at: 0,
				details: 'Editing foo.ts',
				id: 'vscode',
				name: 'Visual Studio Code',
				state: 'Workspace: my-repo',
				timestamps: {},
				type: ActivityType.Playing,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.vscode).toEqual({
			file: 'foo.ts',
			logo: null,
			workspace: 'my-repo',
		});
		expect(PresenceSchema.safeParse(result).success).toBe(true);
	});

	it('returns a `null` VS Code file and workspace without details or state', async ({
		expect,
	}) => {
		const data = createPresenceUpdate([
			{
				application_id: '383226320970055681',
				created_at: 0,
				id: 'vscode',
				name: 'Visual Studio Code',
				timestamps: {},
				type: ActivityType.Playing,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.vscode).toMatchObject({
			file: null,
			workspace: null,
		});
	});

	it('passes through unknown activity types via `activities`', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				application_id: 'some-game-id',
				created_at: 0,
				details: 'In menu',
				id: 'game-1',
				name: 'Game',
				timestamps: {
					start: 1_000,
				},
				type: ActivityType.Playing,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.activities).toHaveLength(1);
		expect(result.activities[0]).toMatchObject({
			application_id: 'some-game-id',
			name: 'Game',
			type: ActivityType.Playing,
		});
	});

	it('passes through a Listening activity that is not Spotify', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				created_at: 0,
				details: 'Song',
				id: 'apple-music',
				name: 'Apple Music',
				state: 'Artist',
				timestamps: {
					start: 1_000,
				},
				type: ActivityType.Listening,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.spotify).toBeNull();
		expect(result.activities).toEqual([
			{
				assets: {},
				created_at: 0,
				details: 'Song',
				id: 'apple-music',
				name: 'Apple Music',
				state: 'Artist',
				timestamps: {
					start: 1_000,
				},
				type: ActivityType.Listening,
			},
		]);
		expect(PresenceSchema.safeParse(result).success).toBe(true);
	});

	it('passes through an activity with no timestamps', async ({ expect }) => {
		const data = createPresenceUpdate([
			{
				created_at: 0,
				id: 'game-1',
				name: 'Game',
				type: ActivityType.Playing,
			},
		]);

		const result = await transformPresenceUpdate(data);
		expect(result.activities).toEqual([
			{
				assets: {},
				created_at: 0,
				id: 'game-1',
				name: 'Game',
				timestamps: {},
				type: ActivityType.Playing,
			},
		]);
		expect(PresenceSchema.safeParse(result).success).toBe(true);
	});
});

function createGuildMemberUpdate(
	overrides: Partial<GuildMemberUpdateData['user']> = {},
): GuildMemberUpdateData {
	return GuildMemberUpdateDataSchema.parse({
		user: {
			avatar: 'hash',
			global_name: 'Test User',
			id: '42',
			username: 'test',
			...overrides,
		},
	});
}

describe('transformGuildMemberUpdate', () => {
	it('produces a presence user with a Discord avatar URL', ({ expect }) => {
		const user = transformGuildMemberUpdate(createGuildMemberUpdate());

		expect(user).toMatchObject({
			id: '42',
			name: 'Test User',
			username: 'test',
		});
		expect(user.avatar?.url).toBe('https://cdn.discordapp.com/avatars/42/hash.webp');
	});

	it('falls back to `null` when `global_name` is missing', ({ expect }) => {
		const user = transformGuildMemberUpdate(
			createGuildMemberUpdate({
				global_name: null,
			}),
		);

		expect(user.name).toBeNull();
	});

	it('returns a `null` avatar when the member has no custom avatar', ({ expect }) => {
		const user = transformGuildMemberUpdate(
			createGuildMemberUpdate({
				avatar: null,
			}),
		);

		expect(user.avatar).toBeNull();
	});
});
