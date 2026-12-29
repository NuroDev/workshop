import { runInDurableObject } from 'cloudflare:test';
import { GatewayDispatchEvents, GatewayOpcodes } from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { ws } from 'msw/ws';
import type { WebSocketHandlerConnection } from 'msw/ws';
import { z } from 'zod';

import { Waiter } from '#/tests/helpers/waiter.ts';
import { server } from '#/tests/mocks/server.mock.ts';

export const GATEWAY_URL = 'wss://gateway.discord.test/';

export const RESUME_URL = 'wss://resume.discord.test/';

export const SESSION_ID = 'mock-session';

export const HEARTBEAT_INTERVAL_MS = 41_250;

export const HELLO = {
	d: {
		_trace: [],
		heartbeat_interval: HEARTBEAT_INTERVAL_MS,
	},
	op: GatewayOpcodes.Hello,
	s: null,
	t: null,
};

export const READY = {
	d: {
		_trace: [],
		resume_gateway_url: RESUME_URL,
		session_id: SESSION_ID,
	},
	op: GatewayOpcodes.Dispatch,
	s: 1,
	t: GatewayDispatchEvents.Ready,
};

const SentFrameSchema = z.object({
	d: z.unknown(),
	op: z.enum(GatewayOpcodes),
});

export type SentFrame = z.infer<typeof SentFrameSchema>;

const ResumeDataSchema = z.object({
	seq: z.number(),
});

type Client = WebSocketHandlerConnection['client'];

export interface MockGatewayOptions {
	acknowledge?: boolean;
	hello?: boolean;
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
 * One WebSocket connection the gateway opened to the mock gateway.
 */
export class MockConnection {
	closeCode: number | null = null;
	readonly frames: Array<SentFrame> = [];
	readonly url: URL;

	readonly #client: Client;
	readonly #stub: DurableObjectStub;
	readonly #waiter = new Waiter();

	constructor(client: Client, stub: DurableObjectStub) {
		this.#client = client;
		this.#stub = stub;
		this.url = client.url;

		client.addEventListener('close', (event) => {
			this.closeCode = event.code;
			this.#waiter.notify();
		});
	}

	async close(code: number): Promise<void> {
		await runInDurableObject(this.#stub, () => {
			this.#client.close(code);
		});
	}

	async closed(): Promise<number> {
		return this.#waiter.until(() => this.closeCode);
	}

	async received(op: GatewayOpcodes, count = 1): Promise<Array<SentFrame>> {
		return this.#waiter.until(() => {
			const frames = this.frames.filter((frame) => frame.op === op);
			return frames.length >= count ? frames : null;
		});
	}

	record(data: unknown): SentFrame {
		const frame = SentFrameSchema.parse(JSON.parse(String(data)));
		this.frames.push(frame);
		this.#waiter.notify();
		return frame;
	}

	/**
	 * It sends from inside the Durable Object, so the gateway's handlers run in the
	 * object's I/O context and can use its storage.
	 */
	async send(frame: object | string): Promise<void> {
		await runInDurableObject(this.#stub, () => {
			this.sendFromHandler(frame);
		});
	}

	sendFromHandler(frame: object | string): void {
		this.#client.send(typeof frame === 'string' ? frame : JSON.stringify(frame));
	}
}

/**
 * A mocked Discord gateway: the `GET /gateway` endpoint, and WebSocket connections to the
 * gateway and resume URLs, recorded in the order the gateway opened them.
 */
export class MockGateway {
	readonly connections: Array<MockConnection> = [];

	readonly #options: Required<MockGatewayOptions>;
	readonly #stub: DurableObjectStub;
	readonly #waiter = new Waiter();

	constructor(stub: DurableObjectStub, options: MockGatewayOptions = {}) {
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
				HttpResponse.json({
					url: GATEWAY_URL,
				}),
			),
			ws.link(`${GATEWAY_URL}*`).addEventListener('connection', accept),
			ws.link(`${RESUME_URL}*`).addEventListener('connection', accept),
		);
	}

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
			connection.sendFromHandler(HELLO);
		}

		this.#waiter.notify();
	}

	#answer(connection: MockConnection, frame: SentFrame): void {
		if (frame.op === GatewayOpcodes.Heartbeat && this.#options.acknowledge) {
			connection.sendFromHandler({
				d: null,
				op: GatewayOpcodes.HeartbeatAck,
				s: null,
				t: null,
			});
			return;
		}

		if (!this.#options.ready) return;

		if (frame.op === GatewayOpcodes.Identify) {
			connection.sendFromHandler(READY);
			return;
		}

		if (frame.op === GatewayOpcodes.Resume) {
			const { seq } = ResumeDataSchema.parse(frame.d);
			connection.sendFromHandler({
				d: {
					_trace: [],
				},
				op: GatewayOpcodes.Dispatch,
				s: seq + 1,
				t: GatewayDispatchEvents.Resumed,
			});
		}
	}
}
