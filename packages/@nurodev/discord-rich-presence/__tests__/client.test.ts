import { reset, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, it, onTestFinished, vi } from 'vite-plus/test';
import { z } from 'zod';

import { subscribeToPresence } from '#/client.ts';
import type {
	PresenceConnectionStatus,
	PresenceSubscription,
	PresenceSubscriptionOptions,
} from '#/client.ts';
import type { DiscordRichPresence } from '#/discord-rich-presence.ts';
import type { Presence } from '#/schemas/presence.ts';
import { StubWebSocket, subscribe } from '#/tests/mocks/client.ts';
import { Waiter } from '#/tests/mocks/gateway.ts';
import { connect, expectedPresence, presenceUpdate } from '#/tests/mocks/presence.ts';

// `DISCORD_USER_IDS` in the test configuration lists `1` and `2`.
const TRACKED_ID = '1';

const ResultFrameSchema = z.object({
	type: z.literal('result'),
});

type Stub = DurableObjectStub<DiscordRichPresence>;

type WebSocketClass = new (url: string) => StubWebSocket;

const PRESENCE_URL = 'https://presence.test/presence';

/**
 * Subscribes with `webSocket` as the global `WebSocket`, and closes the subscription when
 * the test finishes. It is the global only while the client is created, which reads it
 * once, so the gateway of the object, in the same isolate, keeps dialing the mock
 * gateway.
 */
function subscribeWith(
	webSocket: WebSocketClass,
	options: Omit<PresenceSubscriptionOptions, 'url' | 'userId'>,
): PresenceSubscription {
	vi.stubGlobal('WebSocket', webSocket);
	const subscription = subscribeToPresence({
		...options,
		url: PRESENCE_URL,
		userId: TRACKED_ID,
	});
	vi.unstubAllGlobals();
	onTestFinished(subscription.unsubscribe);

	return subscription;
}

/**
 * What one subscription handed its callbacks, in order.
 */
class Subscription {
	/**
	 * Every presence delivered to `onPresence`.
	 */
	readonly presences: Array<Presence | null> = [];
	/**
	 * Every status delivered to `onStatus`.
	 */
	readonly statuses: Array<PresenceConnectionStatus> = [];
	/**
	 * Closes the subscription.
	 */
	readonly unsubscribe: () => void;

	readonly #waiter = new Waiter();

	constructor(webSocket: WebSocketClass) {
		this.unsubscribe = subscribeWith(webSocket, {
			onPresence: (presence) => {
				this.presences.push(presence);
				this.#waiter.notify();
			},
			onStatus: (status) => {
				this.statuses.push(status);
				this.#waiter.notify();
			},
		}).unsubscribe;
	}

	/**
	 * Resolves with the presences delivered, once there are at least `count`.
	 */
	async received(count: number): Promise<Array<Presence | null>> {
		return this.#waiter.until(() =>
			this.presences.length >= count ? this.presences : null,
		);
	}

	/**
	 * Resolves once the connection has reported `status`.
	 */
	async reported(status: PresenceConnectionStatus): Promise<void> {
		await this.#waiter.until(() => (this.statuses.includes(status) ? true : null));
	}
}

/**
 * While `holding`, keeps back the results of calls the server answered, so a test decides
 * when a `get` settles.
 */
class ResultGate {
	holding = false;

	readonly #held: Array<() => void> = [];
	readonly #waiter = new Waiter();

	/**
	 * Keeps back a result, until {@link ResultGate.release}.
	 */
	hold(deliver: () => void): void {
		this.#held.push(deliver);
		this.#waiter.notify();
	}

	/**
	 * Resolves once the server has answered a call that is held back.
	 */
	async held(): Promise<void> {
		await this.#waiter.until(() => (this.#held.length > 0 ? true : null));
	}

	/**
	 * Hands every held result to the client, and stops holding.
	 */
	release(): void {
		this.holding = false;
		for (const deliver of this.#held.splice(0)) {
			deliver();
		}
	}
}

function isResult(data: unknown): boolean {
	return ResultFrameSchema.safeParse(JSON.parse(String(data))).success;
}

/**
 * Creates an object on a mock gateway, and a `WebSocket` that dials it through a
 * {@link ResultGate}.
 */
async function setUp(): Promise<
	Awaited<ReturnType<typeof connect>> & {
		gate: ResultGate;
		stub: Stub;
		webSocket: WebSocketClass;
	}
> {
	const stub = env.DISCORD_RICH_PRESENCE.getByName(crypto.randomUUID());
	const gate = new ResultGate();
	const connected = await connect(stub);

	return {
		...connected,
		gate,
		stub,
		webSocket: class extends StubWebSocket {
			constructor(url: string) {
				super(stub, url);
			}

			override dispatchEvent(event: Event): boolean {
				if (!gate.holding || !('data' in event) || !isResult(event.data)) {
					return super.dispatchEvent(event);
				}

				gate.hold(() => {
					super.dispatchEvent(event);
				});
				return true;
			}
		},
	};
}

afterEach(async () => {
	await reset();
});

describe('subscribeToPresence', () => {
	it('delivers `null` before the first update, then every update in order', async ({
		expect,
	}) => {
		const { first, webSocket } = await setUp();
		const subscription = new Subscription(webSocket);
		const snapshot = await subscription.received(1);
		expect(snapshot).toEqual([null]);

		await first.send(presenceUpdate(TRACKED_ID, 2));
		await first.send(presenceUpdate(TRACKED_ID, 3, { status: 'idle' }));

		const presences = await subscription.received(3);
		expect(presences).toEqual([
			null,
			expectedPresence(TRACKED_ID),
			expectedPresence(TRACKED_ID, 'idle'),
		]);
	});

	it('delivers the stored snapshot on subscribe', async ({ expect }) => {
		const { first, stub, webSocket } = await setUp();
		const earlier = await subscribe(stub, TRACKED_ID);
		await first.send(presenceUpdate(TRACKED_ID, 2));
		await earlier.received(1);

		const subscription = new Subscription(webSocket);

		const presences = await subscription.received(1);
		expect(presences).toEqual([expectedPresence(TRACKED_ID)]);
	});

	it('needs no status handler', async ({ expect }) => {
		const { webSocket } = await setUp();
		const delivered = Promise.withResolvers<Presence | null>();

		subscribeWith(webSocket, {
			onPresence: delivered.resolve,
		});

		const presence = await delivered.promise;
		expect(presence).toBeNull();
	});

	it('reports the connection status, and `closed` once closed', async ({ expect }) => {
		const { webSocket } = await setUp();
		const subscription = new Subscription(webSocket);
		await subscription.received(1);
		expect(subscription.statuses).toEqual(['connecting', 'connected']);

		subscription.unsubscribe();

		expect(subscription.statuses).toEqual(['connecting', 'connected', 'closed']);
	});

	it('delivers nothing once closed', async ({ expect }) => {
		const { first, stub, webSocket } = await setUp();
		const subscription = new Subscription(webSocket);
		await subscription.received(1);
		const other = await subscribe(stub, TRACKED_ID);

		subscription.unsubscribe();
		await first.send(presenceUpdate(TRACKED_ID, 2));
		await other.received(1);

		expect(subscription.presences).toEqual([null]);
	});

	it('discards a snapshot that an update overtook', async ({ expect }) => {
		const { first, gate, webSocket } = await setUp();
		gate.holding = true;
		const subscription = new Subscription(webSocket);
		await gate.held();

		await first.send(presenceUpdate(TRACKED_ID, 2));
		await subscription.received(1);
		gate.release();
		await first.send(presenceUpdate(TRACKED_ID, 3, { status: 'idle' }));

		const presences = await subscription.received(2);
		expect(presences).toEqual([
			expectedPresence(TRACKED_ID),
			expectedPresence(TRACKED_ID, 'idle'),
		]);
	});

	it('drops a snapshot that the close cut short', async ({ expect }) => {
		const { gate, stub, webSocket } = await setUp();
		gate.holding = true;
		const subscription = new Subscription(webSocket);
		await gate.held();

		subscription.unsubscribe();
		gate.release();
		// A round trip to the object, by when the client has settled the `get`.
		await stub.getHealth();

		expect(subscription.presences).toEqual([]);
	});

	it('drops a snapshot that arrives as it closes', async ({ expect }) => {
		const { gate, stub, webSocket } = await setUp();
		gate.holding = true;
		const subscription = new Subscription(webSocket);
		await gate.held();

		gate.release();
		subscription.unsubscribe();
		await stub.getHealth();

		expect(subscription.presences).toEqual([]);
	});

	it('asks for the snapshot again once a lost connection is back', async ({
		expect,
	}) => {
		const { gate, stub, webSocket } = await setUp();
		gate.holding = true;
		const subscription = new Subscription(webSocket);
		await gate.held();

		// The answer to the first `get` dies with the connection, and the client reconnects.
		gate.holding = false;
		await runInDurableObject(stub, (_, ctx) => {
			for (const ws of ctx.getWebSockets()) {
				ws.close();
			}
		});
		await subscription.reported('disconnected');
		expect(subscription.presences).toEqual([]);

		const presences = await subscription.received(1);
		expect(presences).toEqual([null]);
		expect(subscription.statuses).toEqual([
			'connecting',
			'connected',
			'disconnected',
			'connecting',
			'connected',
		]);
	});
});
