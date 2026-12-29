import site from '@nurodev/astro/site';
import type { Presence } from '@nurodev/durable-discord-presence/client';

export const ACTIVE_PRESENCE = {
	activeOn: {
		desktop: true,
		mobile: false,
		web: false,
	},
	activities: [],
	customStatus: null,
	spotify: {
		album: 'Discovery',
		artist: 'Daft Punk',
		artwork: {
			height: 640,
			mimeType: 'image/jpeg',
			url: 'https://i.scdn.co/image/artwork',
			width: 640,
		},
		song: 'Digital Love',
		timestamps: {
			end: '2026-01-01T00:05:00.000Z',
			start: '2026-01-01T00:00:00.000Z',
		},
		trackId: 'track-id',
	},
	status: {
		code: 'online',
		message: 'Online',
	},
	user: {
		avatar: null,
		id: site.discordUserId,
		name: null,
		username: null,
	},
	vscode: null,
} as const satisfies Presence;
