import type { Presence } from '#/schemas/presence.ts';
import type { Status } from '#/schemas/utils.ts';

// Restates `ReadableStatusEnum`, so an expected message does not come from the code under
// test.
const READABLE_STATUS = {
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
			message: READABLE_STATUS[status],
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
