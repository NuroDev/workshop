import { DurabilitySocketClient } from 'durability/client';
import type { SocketStatus } from 'durability/client';

import type { Presence } from '#/schemas/presence.ts';
import type { PresenceSocket } from '#/socket.ts';
import { getPresenceUrl } from '#/utils/presence-url.ts';

export type { Presence } from '#/schemas/presence.ts';

/**
 * The state of a presence subscription's connection. It reconnects by itself while
 * `disconnected`, and stays `closed` once the subscription is closed.
 */
export type PresenceConnectionStatus = SocketStatus;

/**
 * Options for {@link subscribeToPresence}.
 */
export interface PresenceSubscriptionOptions {
	/**
	 * Called with the user's presence: the stored snapshot once subscribed (null when
	 * there is none yet), then every update.
	 */
	onPresence: (presence: Presence | null) => void;
	/**
	 * Called with the connection status, at once and on every change.
	 */
	onStatus?: (status: PresenceConnectionStatus) => void;
	/**
	 * Where the presence endpoint is served. The user ID is appended as the last path
	 * segment. An absolute ws(s) or http(s) URL, or a path resolved against the page.
	 */
	url: string | URL;
	/**
	 * The Discord user ID to subscribe to.
	 */
	userId: string;
}

/**
 * A subscription to one user's presence.
 */
export interface PresenceSubscription {
	/**
	 * Closes the subscription for good. `onPresence` is not called again.
	 */
	unsubscribe: () => void;
}

/**
 * Subscribes to one user's presence.
 *
 * ```ts
 * const { unsubscribe } = subscribeToPresence({
 * 	onPresence: (presence) => render(presence),
 * 	url: '/presence',
 * 	userId: '123',
 * });
 * ```
 */
export function subscribeToPresence(
	options: PresenceSubscriptionOptions,
): PresenceSubscription {
	const { onPresence, onStatus, url, userId } = options;
	const client = new DurabilitySocketClient<PresenceSocket>({
		url: (id) => getPresenceUrl(url, id),
	});
	const connection = client.connect(userId);

	// Each delivery, resync and close bumps the revision, so a snapshot is delivered only
	// when nothing newer happened while it was requested.
	let revision = 0;
	// Whether a `get` failed with nothing newer delivered since. The connection does not
	// resync after it drops a call, so the snapshot is asked for again once it is back.
	let owed = false;

	async function deliverSnapshot(): Promise<void> {
		revision += 1;
		owed = false;
		const requested = revision;
		const [snapshot] = await Promise.allSettled([connection.rpc.get()]);
		if (revision !== requested) return;

		owed = snapshot.status === 'rejected';
		if (snapshot.status === 'fulfilled') onPresence(snapshot.value);
	}

	connection.on.presence((presence) => {
		revision += 1;
		onPresence(presence);
	});
	connection.on.resync(() => {
		void deliverSnapshot();
	});
	connection.on.status((status) => {
		if (status === 'connected' && owed) void deliverSnapshot();
		onStatus?.(status);
	});

	return {
		unsubscribe: () => {
			revision += 1;
			connection.close();
		},
	};
}
