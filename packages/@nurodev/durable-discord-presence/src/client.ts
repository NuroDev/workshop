import { Result, TaggedError } from 'better-result';
import { DurabilitySocketClient } from 'durability/client';
import type { SocketConnection, SocketStatus } from 'durability/client';

import type { Presence } from '#/schemas/presence.schema.ts';
import type { PresenceSocket } from '#/socket.ts';
import { getPresenceUrl } from '#/utils/presence-url.ts';

export type { Presence } from '#/schemas/presence.schema.ts';

const PRESENCE_REQUEST_TIMEOUT_MS = 5_000;

/**
 * The state of a presence subscription's connection. It reconnects by itself while
 * `disconnected`, and stays `closed` once the subscription is closed.
 */
export type PresenceConnectionStatus = SocketStatus;

/**
 * Options for {@link getPresence}.
 */
export interface PresenceRequestOptions {
	/**
	 * Where the presence endpoint is served. The user ID is appended as the last path
	 * segment. An absolute ws(s) or http(s) URL, or a path resolved against the page.
	 */
	url: string | URL;
	/**
	 * The Discord user ID.
	 */
	userId: string;
}

/**
 * Options for {@link subscribeToPresence}.
 */
export interface PresenceSubscriptionOptions extends PresenceRequestOptions {
	/**
	 * Called with the user's presence: the stored snapshot once subscribed (null when
	 * there is none yet), then every update.
	 */
	onPresence: (presence: Presence | null) => void;
	/**
	 * Called with the connection status, at once and on every change.
	 */
	onStatus?: (status: PresenceConnectionStatus) => void;
}

/**
 * {@link getPresence} could not read the presence: the connection was lost or refused, the
 * server failed, or no answer came in time. `cause` is the original failure.
 */
export class PresenceRequestError extends TaggedError('PresenceRequestError')<{
	cause: unknown;
	message: string;
}> {
	constructor(args: { cause: unknown; userId: string }) {
		super({
			cause: args.cause,
			message: `Could not read the presence of user ${args.userId}`,
		});
	}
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
	const { onPresence, onStatus } = options;
	const connection = connect(options);

	let revision = 0;
	let snapshotFailed = false;

	function supersede(): () => boolean {
		revision += 1;
		const current = revision;
		return () => revision === current;
	}

	async function deliverSnapshot(): Promise<void> {
		const isLatest = supersede();
		snapshotFailed = false;
		const [snapshot] = await Promise.allSettled([connection.rpc.get()]);
		if (!isLatest()) return;

		snapshotFailed = snapshot.status === 'rejected';
		if (snapshot.status === 'fulfilled') onPresence(snapshot.value);
	}

	connection.on.presence((presence) => {
		supersede();
		onPresence(presence);
	});
	connection.on.resync(() => {
		void deliverSnapshot();
	});
	connection.on.status((status) => {
		// durability does not resync after a reconnect that dropped a call.
		if (status === 'connected' && snapshotFailed) void deliverSnapshot();
		onStatus?.(status);
	});

	return {
		unsubscribe: () => {
			supersede();
			connection.close();
		},
	};
}

/**
 * Reads one user's stored presence once, without subscribing. The connection closes as
 * soon as the read settles.
 *
 * ```ts
 * const result = await getPresence({
 * 	url: '/presence',
 * 	userId: '123',
 * });
 * if (result.isOk()) render(result.value);
 * ```
 *
 * @returns `Ok` with the presence, or `null` when there is none yet, or `Err` as soon as
 *   the connection fails, or when no answer comes within 5 seconds
 */
export async function getPresence(
	options: PresenceRequestOptions,
): Promise<Result<Presence | null, PresenceRequestError>> {
	const connection = connect(options, PRESENCE_REQUEST_TIMEOUT_MS);
	const read = connection.rpc.get();
	const presence = await Result.tryPromise({
		catch: (cause) =>
			new PresenceRequestError({
				cause,
				userId: options.userId,
			}),
		try: async () => Promise.race([read, rejectOnDisconnect(connection)]),
	});
	connection.close();

	return presence;
}

async function rejectOnDisconnect(
	connection: SocketConnection<PresenceSocket>,
): Promise<never> {
	return new Promise((_resolve, reject) => {
		connection.on.status((status) => {
			if (status === 'disconnected') {
				reject(new Error('The connection could not be opened'));
			}
		});
	});
}

function connect(
	{ url, userId }: PresenceRequestOptions,
	timeoutMs?: number,
): SocketConnection<PresenceSocket> {
	const client = new DurabilitySocketClient<PresenceSocket>({
		timeoutMs,
		url: (id) => getPresenceUrl(url, id),
	});

	return client.connect(userId);
}
