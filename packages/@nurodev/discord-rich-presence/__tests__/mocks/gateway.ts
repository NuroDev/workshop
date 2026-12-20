import { runInDurableObject } from 'cloudflare:test';
import { GatewayDispatchEvents, GatewayOpcodes } from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { ws } from 'msw/ws';
import type { WebSocketHandlerConnection } from 'msw/ws';
import { z } from 'zod';

import { server } from '#/tests/mocks/server.ts';

/**
 * The URL the mocked `GET /gateway` endpoint hands out.
 */
export const GATEWAY_URL = 'wss://gateway.discord.test/';

/**
 * The `resume_gateway_url` the mock gateway sends in `READY`.
 */
export const RESUME_URL = 'wss://resume.discord.test/';

/**
 * The `session_id` the mock gateway sends in `READY`.
 */
export const SESSION_ID = 'mock-session';

/**
 * The `heartbeat_interval` the mock gateway sends in `HELLO`, Discord's usual value.
 */
export const HEARTBEAT_INTERVAL_MS = 41_250;

/**
 * The `HELLO` frame the mock gateway opens each connection with.
 */
export const HELLO = {
	d: { _trace: [], heartbeat_interval: HEARTBEAT_INTERVAL_MS },
	op: GatewayOpcodes.Hello,
	s: null,
	t: null,
};

const SentFrameSchema = z.object({
	d: z.unknown(),
	op: z.enum(GatewayOpcodes),
});

/**
 * A frame the gateway sent to Discord.
 */
export type SentFrame = z.infer<typeof SentFrameSchema>;

const ResumeDataSchema = z.object({
	seq: z.number(),
});

type Client = WebSocketHandlerConnection['client'];

// Any Durable Object of the test worker that owns a gateway.
type Stub = DurableObjectStub<Rpc.DurableObjectBranded>;

/**
 * How the mock gateway answers the gateway, by default as Discord does.
 */
export interface MockGatewayOptions {
	/**
	 * Whether heartbeats are acknowledged.
	 */
	acknowledge?: boolean;
	/**
	 * Whether a new connection receives `HELLO`.
	 */
	hello?: boolean;
	/**
	 * Whether `IDENTIFY` is answered with `READY`, and `RESUME` with `RESUMED`.
	 */
	ready?: boolean;
}

/**
 * Under v8 coverage, `@cloudflare/vitest-plugin` defines a bare `window` object, and
 * msw's WebSocket link calls `window.addEventListener` whenever a `window` exists. Give
 * that object the listener method msw expects.
 */
function patchCoverageWindow(): void {
	// The DOM types claim `window` always exists, which is not so in a worker.
	const scope: { window?: object } = globalThis;
	const coverageWindow = scope.window;
	if (coverageWindow === undefined || 'addEventListener' in coverageWindow) return;

	Object.assign(coverageWindow, {
		addEventListener: (): void => {},
	});
}

/**
 * Resolves once `read` returns something other than null, re-checking on each `notify()`.
 */
export class Waiter {
	readonly #checks = new Set<() => void>();

	notify(): void {
		for (const check of this.#checks) {
			check();
		}
	}

	async until<T>(read: () => T | null): Promise<T> {
		return new Promise((resolve) => {
			const check = (): void => {
				const value = read();
				if (value === null) return;

				this.#checks.delete(check);
				resolve(value);
			};

			this.#checks.add(check);
			check();
		});
	}
}

/**
 * One WebSocket connection the gateway opened to the mock gateway.
 */
export class MockConnection {
	/**
	 * The code the connection closed with, or null while it is open.
	 */
	closeCode: number | null = null;
	/**
	 * Every frame the gateway sent on this connection.
	 */
	readonly frames: Array<SentFrame> = [];
	/**
	 * The URL the gateway connected to.
	 */
	readonly url: URL;

	readonly #client: Client;
	readonly #stub: Stub;
	readonly #waiter = new Waiter();

	constructor(client: Client, stub: Stub) {
		this.#client = client;
		this.#stub = stub;
		this.url = client.url;

		client.addEventListener('close', (event) => {
			this.closeCode = event.code;
			this.#waiter.notify();
		});
	}

	/**
	 * Closes the connection from Discord's side.
	 */
	async close(code: number): Promise<void> {
		await runInDurableObject(this.#stub, () => {
			this.#client.close(code);
		});
	}

	/**
	 * Resolves with the code the connection closed with.
	 */
	async closed(): Promise<number> {
		return this.#waiter.until(() => this.closeCode);
	}

	/**
	 * Resolves with the frames of `op` the gateway sent, once there are at least `count`.
	 */
	async received(op: GatewayOpcodes, count = 1): Promise<Array<SentFrame>> {
		return this.#waiter.until(() => {
			const frames = this.frames.filter((frame) => frame.op === op);
			return frames.length >= count ? frames : null;
		});
	}

	/**
	 * Records a frame the gateway sent.
	 */
	record(data: unknown): SentFrame {
		const frame = SentFrameSchema.parse(JSON.parse(String(data)));
		this.frames.push(frame);
		this.#waiter.notify();
		return frame;
	}

	/**
	 * Sends a frame from Discord's side: an object as JSON, or a string as it is.
	 *
	 * It sends from inside the Durable Object, so the gateway's handlers run in the
	 * object's I/O context and can use its storage.
	 */
	async send(frame: object | string): Promise<void> {
		await runInDurableObject(this.#stub, () => {
			this.reply(frame);
		});
	}

	/**
	 * Sends a frame from Discord's side, from a handler that already runs in the object.
	 */
	reply(frame: object | string): void {
		this.#client.send(typeof frame === 'string' ? frame : JSON.stringify(frame));
	}
}

/**
 * A mocked Discord gateway: the `GET /gateway` endpoint, and WebSocket connections to the
 * gateway and resume URLs, recorded in the order the gateway opened them.
 */
export class MockGateway {
	/**
	 * Every connection the gateway opened, in order.
	 */
	readonly connections: Array<MockConnection> = [];

	readonly #options: Required<MockGatewayOptions>;
	readonly #stub: Stub;
	readonly #waiter = new Waiter();

	constructor(stub: Stub, options: MockGatewayOptions = {}) {
		this.#stub = stub;
		this.#options = {
			acknowledge: options.acknowledge ?? true,
			hello: options.hello ?? true,
			ready: options.ready ?? true,
		};

		const accept = (connection: WebSocketHandlerConnection): void => {
			this.#accept(connection.client);
		};

		patchCoverageWindow();
		server.use(
			http.get('https://discord.com/api/gateway', () =>
				HttpResponse.json({ url: GATEWAY_URL }),
			),
			ws.link(`${GATEWAY_URL}*`).addEventListener('connection', accept),
			ws.link(`${RESUME_URL}*`).addEventListener('connection', accept),
		);
	}

	/**
	 * Resolves with the connection at `index`, once the gateway has opened it.
	 */
	async connection(index: number): Promise<MockConnection> {
		return this.#waiter.until(() => this.connections.at(index) ?? null);
	}

	#accept(client: Client): void {
		const connection = new MockConnection(client, this.#stub);
		this.connections.push(connection);

		client.addEventListener('message', (event) => {
			this.#answer(connection, connection.record(event.data));
		});

		if (this.#options.hello) {
			connection.reply(HELLO);
		}

		this.#waiter.notify();
	}

	#answer(connection: MockConnection, frame: SentFrame): void {
		if (frame.op === GatewayOpcodes.Heartbeat && this.#options.acknowledge) {
			connection.reply({
				d: null,
				op: GatewayOpcodes.HeartbeatAck,
				s: null,
				t: null,
			});
			return;
		}

		if (!this.#options.ready) return;

		if (frame.op === GatewayOpcodes.Identify) {
			connection.reply({
				d: { _trace: [], resume_gateway_url: RESUME_URL, session_id: SESSION_ID },
				op: GatewayOpcodes.Dispatch,
				s: 1,
				t: GatewayDispatchEvents.Ready,
			});
			return;
		}

		if (frame.op === GatewayOpcodes.Resume) {
			const { seq } = ResumeDataSchema.parse(frame.d);
			connection.reply({
				d: { _trace: [] },
				op: GatewayOpcodes.Dispatch,
				s: seq + 1,
				t: GatewayDispatchEvents.Resumed,
			});
		}
	}
}
