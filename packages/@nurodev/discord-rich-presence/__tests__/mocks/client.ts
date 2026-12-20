import { DurabilitySocketClient } from 'durability/client';
import type { SocketConnection } from 'durability/client';
import { onTestFinished } from 'vite-plus/test';

import type { Presence } from '#/schemas/presence.ts';
import type { PresenceSocket } from '#/socket.ts';
import { Waiter } from '#/tests/mocks/gateway.ts';

type Stub = DurableObjectStub<Rpc.DurableObjectBranded>;

/**
 * A WebSocket that dials a Durable Object through its `fetch`, as a Worker that forwards
 * the upgrade does, since the test pool has no port to connect to.
 */
class StubWebSocket extends EventTarget {
	#socket: WebSocket | null = null;

	constructor(stub: Stub, url: string) {
		super();
		void this.#open(stub, url);
	}

	close(code?: number, reason?: string): void {
		this.#socket?.close(code, reason);
	}

	send(message: string): void {
		this.#socket?.send(message);
	}

	async #open(stub: Stub, url: string): Promise<void> {
		const response = await stub.fetch(url, {
			headers: {
				Upgrade: 'websocket',
			},
		});
		const socket = response.webSocket;
		if (socket === null) {
			this.dispatchEvent(new CloseEvent('close', { code: response.status }));
			return;
		}

		socket.accept();
		socket.addEventListener('message', (event) => {
			this.dispatchEvent(new MessageEvent('message', { data: event.data }));
		});
		socket.addEventListener('close', (event) => {
			this.dispatchEvent(
				new CloseEvent('close', { code: event.code, reason: event.reason }),
			);
		});
		this.#socket = socket;
		this.dispatchEvent(new Event('open'));
	}
}

/**
 * A browser client subscribed to one user's presence socket, through the real
 * `durability/client`. It closes when the test finishes.
 */
export class PresenceClient {
	/**
	 * Every presence the client received, in order.
	 */
	readonly presences: Array<Presence> = [];

	readonly #connection: SocketConnection<PresenceSocket>;
	readonly #subscribed: Promise<void>;
	readonly #waiter = new Waiter();

	constructor(stub: Stub, userId: string) {
		const client = new DurabilitySocketClient<PresenceSocket>({
			url: (id) => `https://presence.test/presence/${id}`,
			webSocket: class extends StubWebSocket {
				constructor(url: string) {
					super(stub, url);
				}
			},
		});
		this.#connection = client.connect(userId);
		onTestFinished(() => {
			this.#connection.close();
		});

		const subscribed = Promise.withResolvers<void>();
		this.#subscribed = subscribed.promise;
		this.#connection.on.resync(() => {
			subscribed.resolve();
		});
		this.#connection.on.presence((presence) => {
			this.presences.push(presence);
			this.#waiter.notify();
		});
	}

	/**
	 * Resolves once the server has acknowledged the subscription, after which every
	 * update reaches the client.
	 */
	async subscribed(): Promise<void> {
		await this.#subscribed;
	}

	/**
	 * Closes the connection for good.
	 */
	close(): void {
		this.#connection.close();
	}

	/**
	 * Asks the server for the stored snapshot, as a client does on `resync`.
	 */
	async get(): Promise<Presence | null> {
		return this.#connection.rpc.get();
	}

	/**
	 * Resolves with the presences received, once there are at least `count`.
	 */
	async received(count: number): Promise<Array<Presence>> {
		return this.#waiter.until(() =>
			this.presences.length >= count ? this.presences : null,
		);
	}
}

/**
 * Opens a client subscribed to `userId` on `stub`, and resolves once it is subscribed.
 */
export async function subscribe(stub: Stub, userId: string): Promise<PresenceClient> {
	const client = new PresenceClient(stub, userId);
	await client.subscribed();
	return client;
}
