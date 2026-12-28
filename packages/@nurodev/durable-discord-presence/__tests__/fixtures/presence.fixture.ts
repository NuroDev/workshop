import type { Presence } from '#/schemas/presence.schema.ts';
import type { Status } from '#/schemas/utils.schema.ts';

const EXPECTED_READABLE_STATUS = {
	dnd: 'Do Not Disturb',
	idle: 'Idle',
	offline: 'Offline',
	online: 'Online',
} as const satisfies Record<Status, string>;

/**
 * The profile of a member from `memberData`, as a presence carries it.
 */
export function expectedUser(userId: string): Presence['user'] {
	return {
		avatar: {
			height: 128,
			mimeType: 'image/webp',
			url: `https://cdn.discordapp.com/avatars/${userId}/abc.webp`,
			width: 128,
		},
		id: userId,
		name: 'nuro',
		username: 'nuro',
	};
}

/**
 * The presence of a member reported with no presence: offline, on no client.
 */
export function expectedOfflinePresence(userId: string): Presence {
	return {
		...expectedPresence(userId, 'offline'),
		activeOn: {
			desktop: false,
			mobile: false,
			web: false,
		},
		user: expectedUser(userId),
	};
}

/**
 * The presence of an update with no activities and no stored profile.
 */
export function expectedPresence(userId: string, status: Status = 'online'): Presence {
	return {
		activeOn: {
			desktop: true,
			mobile: false,
			web: false,
		},
		activities: [],
		customStatus: null,
		spotify: null,
		status: {
			code: status,
			message: EXPECTED_READABLE_STATUS[status],
		},
		user: {
			avatar: null,
			id: userId,
			name: null,
			username: null,
		},
		vscode: null,
	};
}
