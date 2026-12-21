import { reset, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { SocketConnectionLostError, SocketTimeoutError } from 'durability/client';
import { afterEach, describe, it, onTestFinished, vi } from 'vite-plus/test';
import { z } from 'zod';

import { PresenceRequestError, getPresence, subscribeToPresence } from '#/client.ts';
import type {
	PresenceConnectionStatus,
	PresenceSubscription,
	PresenceSubscriptionOptions,
} from '#/client.ts';
import type { DiscordRichPresence } from '#/discord-rich-presence.ts';
import type { Presence } from '#/schemas/presence.ts';
import { TRACKED_ID, UNTRACKED_ID, presenceUpdate } from '#/tests/fixtures/discord.ts';
import { expectedPresence } from '#/tests/fixtures/presence.ts';
import { createStub, roundTrip } from '#/tests/helpers/durable-object.ts';
import { Waiter } from '#/tests/helpers/waiter.ts';
import { PRESENCE_URL, StubWebSocket, subscribe } from '#/tests/mocks/client.ts';
import { connect } from '#/tests/mocks/presence.ts';

const ResultFrameSchema = z.object({
	type: z.literal('result'),
});

const HELD_TIMER_ID = -1;

type WebSocketClass = new (url: string) => StubWebSocket;

/**
 * `webSocket` is the global only while the client is created, which reads it once, so the
 * gateway of the object, in the same isolate, keeps dialing the mock gateway.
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

class Subscription {
	readonly presences: Array<Presence | null> = [];
	readonly statuses: Array<PresenceConnectionStatus> = [];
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

	async received(count: number): Promise<Array<Presence | null>> {
		return this.#waiter.until(() =>
			this.presences.length >= count ? this.presences : null,
		);
	}

	async reported(status: PresenceConnectionStatus): Promise<void> {
		await this.#waiter.until(() => (this.statuses.includes(status) ? true : null));
	}
}

class ResultGate {
	holding = false;

	readonly #held: Array<() => void> = [];
	readonly #waiter = new Waiter();

	hold(deliver: () => void): void {
		this.#held.push(deliver);
		this.#waiter.notify();
	}

	async held(): Promise<void> {
		await this.#waiter.until(() => (this.#held.length > 0 ? true : null));
	}

	release(): void {
		this.holding = false;
		for (const deliver of this.#held.splice(0)) {
			deliver();
		}
	}
}

/**
 * The stubbed `setTimeout` is the global only for one synchronous run, so the Durable
 * Objects in the same isolate keep real timers.
 */
class HeldTimers {
	readonly delays: Array<number> = [];

	readonly #callbacks: Array<() => void> = [];

	run<T>(action: () => T): T {
		const { setTimeout: original } = globalThis;
		vi.stubGlobal('setTimeout', (callback: () => void, delay: number) => {
			this.#callbacks.push(callback);
			this.delays.push(delay);
			return HELD_TIMER_ID;
		});
		const value = action();
		vi.stubGlobal('setTimeout', original);

		return value;
	}

	elapse(): void {
		this.run(() => {
			for (const callback of this.#callbacks.splice(0)) {
				callback();
			}
		});
	}
}

class Dialer {
	readonly sockets: Array<'closed' | 'open'> = [];
	readonly webSocket: WebSocketClass;

	#disconnects = 0;
	readonly #waiter = new Waiter();

	constructor(base: WebSocketClass, timers: HeldTimers) {
		const { sockets } = this;
		const disconnect = (index: number): void => {
			sockets[index] = 'closed';
			this.#disconnects += 1;
			this.#waiter.notify();
		};

		this.webSocket = class extends base {
			readonly #index = sockets.push('open') - 1;

			override close(code?: number, reason?: string): void {
				sockets[this.#index] = 'closed';
				super.close(code, reason);
			}

			override dispatchEvent(event: Event): boolean {
				const delivered = timers.run(() => super.dispatchEvent(event));
				if (event.type === 'close') disconnect(this.#index);

				return delivered;
			}
		};
	}

	async disconnected(count: number): Promise<void> {
		await this.#waiter.until(() => (this.#disconnects >= count ? true : null));
	}
}

async function requestPresence(
	webSocket: WebSocketClass,
	timers: HeldTimers,
	userId = TRACKED_ID,
): ReturnType<typeof getPresence> {
	vi.stubGlobal('WebSocket', webSocket);
	const presence = timers.run(async () =>
		getPresence({
			url: PRESENCE_URL,
			userId,
		}),
	);
	vi.unstubAllGlobals();

	return presence;
}

function isResult(data: unknown): boolean {
	return ResultFrameSchema.safeParse(JSON.parse(String(data))).success;
}

async function setUp(): Promise<
	Awaited<ReturnType<typeof connect>> & {
		gate: ResultGate;
		stub: DurableObjectStub<DiscordRichPresence>;
		webSocket: WebSocketClass;
	}
> {
	const stub = createStub(env.DISCORD_RICH_PRESENCE);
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
		await roundTrip(stub);

		expect(subscription.presences).toEqual([]);
	});

	it('drops a snapshot that arrives as it closes', async ({ expect }) => {
		const { gate, stub, webSocket } = await setUp();
		gate.holding = true;
		const subscription = new Subscription(webSocket);
		await gate.held();

		gate.release();
		subscription.unsubscribe();
		await roundTrip(stub);

		expect(subscription.presences).toEqual([]);
	});

	it('asks for the snapshot again once a lost connection is back', async ({
		expect,
	}) => {
		const { gate, stub, webSocket } = await setUp();
		gate.holding = true;
		const subscription = new Subscription(webSocket);
		await gate.held();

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

describe('getPresence', () => {
	it('reads `null` before the first update, then closes', async ({ expect }) => {
		const { webSocket } = await setUp();
		const timers = new HeldTimers();
		const dialer = new Dialer(webSocket, timers);

		const result = await requestPresence(dialer.webSocket, timers);

		expect(result.isOk() && result.value).toBeNull();
		expect(dialer.sockets).toEqual(['closed']);
		timers.elapse();
		expect(dialer.sockets).toEqual(['closed']);
	});

	it('reads the stored presence', async ({ expect }) => {
		const { first, stub, webSocket } = await setUp();
		const earlier = await subscribe(stub, TRACKED_ID);
		await first.send(presenceUpdate(TRACKED_ID, 2));
		await earlier.received(1);
		const timers = new HeldTimers();
		const dialer = new Dialer(webSocket, timers);

		const result = await requestPresence(dialer.webSocket, timers);

		expect(result.isOk() && result.value).toEqual(expectedPresence(TRACKED_ID));
		expect(dialer.sockets).toEqual(['closed']);
	});

	it('fails without dialing again when the connection is lost', async ({ expect }) => {
		const { gate, stub, webSocket } = await setUp();
		gate.holding = true;
		const timers = new HeldTimers();
		const dialer = new Dialer(webSocket, timers);
		const request = requestPresence(dialer.webSocket, timers);
		await gate.held();

		await runInDurableObject(stub, (_, ctx) => {
			for (const ws of ctx.getWebSockets()) {
				ws.close();
			}
		});
		const result = await request;

		expect(result.isErr() && result.error).toBeInstanceOf(PresenceRequestError);
		expect(result.isErr() && result.error.cause).toBeInstanceOf(
			SocketConnectionLostError,
		);
		timers.elapse();
		expect(dialer.sockets).toEqual(['closed']);
	});

	it('gives up after 5 seconds without an answer', async ({ expect }) => {
		const { gate, webSocket } = await setUp();
		gate.holding = true;
		const timers = new HeldTimers();
		const dialer = new Dialer(webSocket, timers);
		const request = requestPresence(dialer.webSocket, timers);
		await gate.held();
		expect(timers.delays).toEqual([5_000]);

		timers.elapse();
		const result = await request;

		expect(result.isErr() && result.error).toMatchObject({
			_tag: 'PresenceRequestError',
			message: `Could not read the presence of user ${TRACKED_ID}`,
		});
		expect(result.isErr() && result.error.cause).toBeInstanceOf(SocketTimeoutError);
		expect(dialer.sockets).toEqual(['closed']);
		timers.elapse();
		expect(dialer.sockets).toEqual(['closed']);
	});

	it('gives up on an untracked user, whose upgrade is refused', async ({ expect }) => {
		const { webSocket } = await setUp();
		const timers = new HeldTimers();
		const dialer = new Dialer(webSocket, timers);
		const request = requestPresence(dialer.webSocket, timers, UNTRACKED_ID);
		await dialer.disconnected(1);

		timers.elapse();
		const result = await request;

		expect(result.isErr() && result.error.cause).toBeInstanceOf(SocketTimeoutError);
		await dialer.disconnected(2);
		timers.elapse();
		expect(dialer.sockets).toEqual(['closed', 'closed']);
	});
});
