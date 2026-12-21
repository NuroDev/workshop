import type { Presence } from '#/schemas/presence.ts';
import type { Status } from '#/schemas/utils.ts';

const EXPECTED_READABLE_STATUS = {
	dnd: 'Do Not Disturb',
	idle: 'Idle',
	offline: 'Offline',
	online: 'Online',
} as const satisfies Record<Status, string>;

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
