import { Result } from 'better-result';

import type { RichPresenceData } from '#/schemas/presence.ts';
import type { RichPresencePayload } from '#/schemas/websocket.ts';
import { RichPresenceDispatchType, RichPresenceOpCodes } from '#/utils/protocol.ts';

export type { RichPresenceData, RichPresenceUser } from '#/schemas/presence.ts';

export type RichPresenceClientStatus = 'connected' | 'connecting' | 'disconnected';

export interface RichPresenceClientOptions {
	/**
	 * Called with the stored presence once the client has subscribed, and again each time
	 * the presence of the user changes. The presence is `null` when the Durable Object
	 * has not seen the user yet.
	 */
	onPresence: (presence: RichPresenceData | null) => void;

	/**
	 * Called each time the connection status changes.
	 */
	onStatusChange?: (status: RichPresenceClientStatus) => void;

	/**
	 * The WebSocket URL that reaches the `/socket` endpoint of the Durable Object.
	 */
	url: string | URL;

	/**
	 * The ID of the Discord user to subscribe to.
	 */
	userId: string;
}

export interface RichPresenceClient {
	/**
	 * Closes the connection and stops the heartbeat.
	 */
	close: () => void;

	/**
	 * The current connection status.
	 */
	readonly status: RichPresenceClientStatus;
}

function parsePayload(data: unknown): RichPresencePayload | null {
	if (typeof data !== 'string') return null;

	const parsed = Result.try<unknown>(() => JSON.parse(data));
	if (parsed.isErr()) return null;

	const payload = parsed.value;
	if (typeof payload !== 'object' || payload === null || !('op' in payload)) {
		return null;
	}

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The Durable Object builds every frame from this type. Validating it again would bundle the schema library into the client.
	return payload as RichPresencePayload;
}

/**
 * Connects to a Discord rich presence Durable Object, subscribes to one user, and keeps
 * the connection alive with heartbeats.
 *
 * The client does not reconnect. Create a new client when `onStatusChange` reports
 * `disconnected`.
 *
 * @example
 * 	```ts
 * 	import { createClient } from '@nurodev/discord-rich-presence/client';
 *
 * 	const client = createClient({
 * 		onPresence: (presence) => {
 * 			console.info(presence?.status.message);
 * 		},
 * 		url: 'wss://example.com/presence',
 * 		userId: '123456789012345678',
 * 	});
 *
 * 	// Later
 * 	client.close();
 * 	```;
 *
 * @param options The WebSocket URL, the user to subscribe to, and the callbacks
 * @returns The client
 */
export function createClient(options: RichPresenceClientOptions): RichPresenceClient {
	let status: RichPresenceClientStatus = 'connecting';
	let heartbeat: ReturnType<typeof setInterval> | undefined;

	const socket = new WebSocket(options.url);

	function setStatus(next: RichPresenceClientStatus): void {
		if (status === next) return;

		status = next;
		options.onStatusChange?.(next);
	}

	function send(payload: RichPresencePayload): void {
		socket.send(JSON.stringify(payload));
	}

	socket.addEventListener('open', (): void => {
		setStatus('connected');
		send({
			d: {
				subscribeToUserId: options.userId,
			},
			op: RichPresenceOpCodes.Initialize,
		});
	});

	socket.addEventListener('message', (event): void => {
		const payload = parsePayload(event.data);

		switch (payload?.op) {
			case RichPresenceOpCodes.Hello: {
				clearInterval(heartbeat);
				heartbeat = setInterval((): void => {
					send({ op: RichPresenceOpCodes.Heartbeat });
				}, payload.d.heartbeatInterval);
				break;
			}
			case RichPresenceOpCodes.Dispatch: {
				if (payload.t === RichPresenceDispatchType.Error) break;

				// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The Durable Object validates a presence before it sends one. Validating it again would bundle the schema library into the client.
				options.onPresence(payload.d as RichPresenceData | null);
				break;
			}
			default: {
				break;
			}
		}
	});

	socket.addEventListener('close', (): void => {
		clearInterval(heartbeat);
		setStatus('disconnected');
	});

	return {
		close: (): void => {
			socket.close();
		},
		get status(): RichPresenceClientStatus {
			return status;
		},
	};
}
