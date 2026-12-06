import { ActivityType, PresenceUpdateStatus } from 'discord-api-types/v10';
import type {
	GatewayGuildMemberUpdateDispatchData,
	GatewayPresenceUpdate,
} from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';
import {
	transformGuildMemberUpdateToDoraUser,
	transformPresenceUpdateToDora,
} from '#/utils/transformers.ts';

describe('transformPresenceUpdateToDora', () => {
	const baseData = {
		activities: [],
		client_status: {
			desktop: PresenceUpdateStatus.Online,
		},
		guild_id: '123',
		status: PresenceUpdateStatus.Online,
		user: {
			id: '42',
		},
	} satisfies GatewayPresenceUpdate;

	it('maps `status` to readable message', async () => {
		const result = await transformPresenceUpdateToDora(baseData);
		expect(result.status).toEqual({
			code: 'online',
			message: 'Online',
		});
	});

	it('reports active platforms from `client_status`', async () => {
		const result = await transformPresenceUpdateToDora({
			...baseData,
			client_status: {
				desktop: PresenceUpdateStatus.Online,
				mobile: PresenceUpdateStatus.DoNotDisturb,
			},
		});

		expect(result.activeOn).toEqual({
			desktop: true,
			mobile: true,
			web: false,
		});
	});

	it('includes user info from the optional user arg', async () => {
		const result = await transformPresenceUpdateToDora(baseData, {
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

	it('extracts Spotify activity', async () => {
		server.use(
			http.get('https://i.scdn.co/image/*', () =>
				HttpResponse.arrayBuffer(new ArrayBuffer(32)),
			),
		);

		const data = {
			...baseData,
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
						end: 2000,
						start: 1000,
					},
					type: ActivityType.Listening,
				},
			],
		} satisfies GatewayPresenceUpdate;

		const result = await transformPresenceUpdateToDora(data);
		expect(result.spotify).toMatchObject({
			album: 'Album',
			artist: 'Artist',
			artwork: {
				url: 'https://i.scdn.co/image/abc',
			},
			song: 'Song',
			trackId: 'trackid',
		});
		expect(result.spotify?.timestamps.start).toBe(new Date(1000).toISOString());
		expect(result.spotify?.timestamps.end).toBe(new Date(2000).toISOString());
	});

	it('extracts custom status emoji', async () => {
		const data: GatewayPresenceUpdate = {
			...baseData,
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
		};

		const result = await transformPresenceUpdateToDora(data);
		expect(result.customStatus).toMatchObject({
			animated: true,
			id: 'emoji-id',
			name: 'smile',
		});
		expect(result.customStatus?.asset.url).toContain('animated=true');
		expect(result.customStatus?.asset.url).toContain('emoji-id.webp');
	});

	it('extracts VS Code activity via `application_id`', async () => {
		const data: GatewayPresenceUpdate = {
			...baseData,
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
		};

		const result = await transformPresenceUpdateToDora(data);
		expect(result.vscode).toMatchObject({
			file: 'foo.ts',
			workspace: 'my-repo',
		});
	});

	it('passes through unknown activity types via `activities`', async () => {
		const data: GatewayPresenceUpdate = {
			...baseData,
			activities: [
				{
					application_id: 'some-game-id',
					created_at: 0,
					details: 'In menu',
					id: 'game-1',
					name: 'Game',
					timestamps: {
						start: 1000,
					},
					type: ActivityType.Playing,
				},
			],
		};

		const result = await transformPresenceUpdateToDora(data);
		expect(result.activities).toHaveLength(1);
		expect(result.activities[0]).toMatchObject({
			application_id: 'some-game-id',
			name: 'Game',
			type: ActivityType.Playing,
		});
	});
});

function createGuildMemberUpdate(
	overrides: Partial<GatewayGuildMemberUpdateDispatchData['user']> = {},
): GatewayGuildMemberUpdateDispatchData {
	return {
		avatar: null,
		banner: null,
		guild_id: 'g',
		joined_at: '2026-01-01T00:00:00Z',
		roles: [],
		user: {
			avatar: 'hash',
			discriminator: '0',
			global_name: 'Test User',
			id: '42',
			username: 'test',
			...overrides,
		},
	};
}

describe('transformGuildMemberUpdateToDoraUser', () => {
	it('produces a `DoraUser` with a Discord avatar URL', () => {
		const user = transformGuildMemberUpdateToDoraUser(createGuildMemberUpdate());

		expect(user).toMatchObject({
			id: '42',
			name: 'Test User',
			username: 'test',
		});
		expect(user.avatar?.url).toBe('https://cdn.discordapp.com/avatars/42/hash.webp');
	});

	it('falls back to `null` when `global_name` is missing', () => {
		const user = transformGuildMemberUpdateToDoraUser(
			createGuildMemberUpdate({
				global_name: null,
			}),
		);

		expect(user.name).toBeNull();
	});

	it('returns a `null` avatar when the member has no custom avatar', () => {
		const user = transformGuildMemberUpdateToDoraUser(
			createGuildMemberUpdate({
				avatar: null,
			}),
		);

		expect(user.avatar).toBeNull();
	});
});
