import { ActivityType, PresenceUpdateStatus } from 'discord-api-types/v10';
import type {
	GatewayGuildMemberUpdateDispatchData,
	GatewayPresenceUpdate,
} from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { describe, it } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';
import {
	transformGuildMemberUpdate,
	transformPresenceUpdate,
} from '#/utils/transformers.ts';

function createPresenceUpdate(
	overrides: Pick<Partial<GatewayPresenceUpdate>, 'activities' | 'client_status'> = {},
): GatewayPresenceUpdate {
	return {
		activities: overrides.activities ?? [],
		client_status: overrides.client_status ?? {
			desktop: PresenceUpdateStatus.Online,
		},
		guild_id: '123',
		status: PresenceUpdateStatus.Online,
		user: {
			id: '42',
		},
	};
}

describe('transformPresenceUpdate', () => {
	it('maps `status` to readable message', async ({ expect }) => {
		const result = await transformPresenceUpdate(createPresenceUpdate());
		expect(result.status).toEqual({
			code: 'online',
			message: 'Online',
		});
	});

	it('reports active platforms from `client_status`', async ({ expect }) => {
		const result = await transformPresenceUpdate(
			createPresenceUpdate({
				client_status: {
					desktop: PresenceUpdateStatus.Online,
					mobile: PresenceUpdateStatus.DoNotDisturb,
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
		const result = await transformPresenceUpdate(createPresenceUpdate(), {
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

		const data = createPresenceUpdate({
			activities: [
				{
					assets: {
						large_image: 'spotify:abc',
						large_text: 'Album',
					},
					created_at: 0,
					details: 'Song',
					id: 'spotify:1',
					name: 'Spotify',
					state: 'Artist',
					sync_id: 'trackid',
					timestamps: {
						end: 2_000,
						start: 1_000,
					},
					type: ActivityType.Listening,
				},
			],
		});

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
	});

	it('extracts custom status emoji', async ({ expect }) => {
		const data = createPresenceUpdate({
			activities: [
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
			],
		});

		const result = await transformPresenceUpdate(data);
		expect(result.customStatus).toMatchObject({
			animated: true,
			id: 'emoji-id',
			name: 'smile',
		});
		expect(result.customStatus?.asset.url).toContain('animated=true');
		expect(result.customStatus?.asset.url).toContain('emoji-id.webp');
	});

	it('extracts VS Code activity via `application_id`', async ({ expect }) => {
		const data = createPresenceUpdate({
			activities: [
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
			],
		});

		const result = await transformPresenceUpdate(data);
		expect(result.vscode).toMatchObject({
			file: 'foo.ts',
			workspace: 'my-repo',
		});
	});

	it('passes through unknown activity types via `activities`', async ({ expect }) => {
		const data = createPresenceUpdate({
			activities: [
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
			],
		});

		const result = await transformPresenceUpdate(data);
		expect(result.activities).toHaveLength(1);
		expect(result.activities[0]).toMatchObject({
			application_id: 'some-game-id',
			name: 'Game',
			type: ActivityType.Playing,
		});
	});

	it('falls back to empty values for a listening activity without Spotify fields', async ({
		expect,
	}) => {
		server.use(http.get('https://i.scdn.co/image/*', () => HttpResponse.error()));

		const result = await transformPresenceUpdate(
			createPresenceUpdate({
				activities: [
					{
						created_at: 0,
						id: 'listening',
						name: 'Other Player',
						type: ActivityType.Listening,
					},
				],
			}),
		);

		expect(result.spotify).toMatchObject({
			album: '',
			artist: '',
			song: '',
			trackId: '',
		});
	});

	it('falls back to empty values for a custom status without an emoji', async ({
		expect,
	}) => {
		const result = await transformPresenceUpdate(
			createPresenceUpdate({
				activities: [
					{
						created_at: 0,
						id: 'custom',
						name: 'Custom Status',
						type: ActivityType.Custom,
					},
				],
			}),
		);

		expect(result.customStatus).toMatchObject({
			animated: false,
			id: '',
			name: '',
		});
		expect(result.customStatus?.asset.url).not.toContain('animated');
	});

	it('reports no file or workspace for an idle VS Code activity', async ({
		expect,
	}) => {
		const result = await transformPresenceUpdate(
			createPresenceUpdate({
				activities: [
					{
						application_id: '383226320970055681',
						created_at: 0,
						id: 'vscode',
						name: 'Visual Studio Code',
						type: ActivityType.Playing,
					},
				],
			}),
		);

		expect(result.vscode).toMatchObject({
			file: null,
			workspace: null,
		});
	});

	it('reports a presence without a status or clients as offline', async ({
		expect,
	}) => {
		const result = await transformPresenceUpdate({
			guild_id: '123',
			user: {
				id: '42',
			},
		});

		expect(result).toMatchObject({
			activeOn: {
				desktop: false,
				mobile: false,
				web: false,
			},
			activities: [],
			status: {
				code: 'offline',
				message: 'Offline',
			},
		});
	});
});

function createGuildMemberUpdate(
	overrides: Pick<
		Partial<GatewayGuildMemberUpdateDispatchData['user']>,
		'avatar' | 'global_name'
	> = {},
): GatewayGuildMemberUpdateDispatchData {
	return {
		avatar: null,
		banner: null,
		guild_id: 'g',
		joined_at: '2026-01-01T00:00:00Z',
		roles: [],
		user: {
			avatar: overrides.avatar === undefined ? 'hash' : overrides.avatar,
			discriminator: '0',
			global_name:
				overrides.global_name === undefined ? 'Test User' : overrides.global_name,
			id: '42',
			username: 'test',
		},
	};
}

describe('transformGuildMemberUpdate', () => {
	it('produces a `RichPresenceUser` with a Discord avatar URL', ({ expect }) => {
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
