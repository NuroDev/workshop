import { GatewayOpcodes } from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { DiscordGatewayListener } from '#listener';

import { server } from './mocks/server';

/**
 * Replace the Durable Object base class the listener extends so it can be
 * constructed in a Node test with a lightweight fake state.
 */
vi.mock('cloudflare:workers', () => ({
	DurableObject: class {
		ctx: unknown;
		env: unknown;

		constructor(state: unknown, env: unknown) {
			this.ctx = state;
			this.env = env;
		}
	},
}));

const GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';
const RESUME_URL = 'wss://resume.example/';
const SESSION_ID = 'session-abc';

type SocketListener = (event: unknown) => void;

class FakeWebSocket {
	static readonly OPEN = 1;
	static readonly instances: Array<FakeWebSocket> = [];

	readonly sent: Array<string> = [];
	readonly url: string;
	readyState = 0;

	private readonly listeners = new Map<string, Array<SocketListener>>();

	constructor(url: string) {
		this.url = url;
		FakeWebSocket.instances.push(this);
	}

	addEventListener(type: string, listener: SocketListener): void {
		const listeners = this.listeners.get(type) ?? [];
		listeners.push(listener);
		this.listeners.set(type, listeners);
	}

	send(data: string): void {
		this.sent.push(data);
	}

	close(): void {
		this.readyState = 3;
	}

	open(): void {
		this.readyState = FakeWebSocket.OPEN;
		this.emit('open', {});
	}

	receive(payload: unknown): void {
		this.emit('message', { data: JSON.stringify(payload) });
	}

	opcodes(): Array<number> {
		return this.sent.map((frame) => (JSON.parse(frame) as { op: number }).op);
	}

	private emit(type: string, event: unknown): void {
		for (const listener of this.listeners.get(type) ?? []) listener(event);
	}
}

class FakeStorage {
	readonly values = new Map<string, unknown>();
	alarmAt: number | null = null;

	async get<T>(key: string): Promise<T | undefined> {
		return this.values.get(key) as T | undefined;
	}

	async put(key: string, value: unknown): Promise<void> {
		this.values.set(key, value);
	}

	async delete(key: string): Promise<boolean> {
		return this.values.delete(key);
	}

	async setAlarm(time: number): Promise<void> {
		this.alarmAt = time;
	}
}

class FakeState {
	readonly storage: FakeStorage;
	pending: Promise<unknown> | null = null;

	constructor(storage = new FakeStorage()) {
		this.storage = storage;
	}

	blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T> {
		const promise = callback();
		this.pending = promise;
		return promise;
	}

	getWebSockets(): Array<WebSocket> {
		return [];
	}
}

const helloFrame = (): unknown => ({
	d: { _trace: [], heartbeat_interval: 45_000 },
	op: GatewayOpcodes.Hello,
	s: null,
	t: null,
});

const readyFrame = (): unknown => ({
	d: { _trace: [], resume_gateway_url: RESUME_URL, session_id: SESSION_ID },
	op: GatewayOpcodes.Dispatch,
	s: 1,
	t: 'READY',
});

function lastSocket(): FakeWebSocket {
	const socket = FakeWebSocket.instances.at(-1);
	if (!socket) throw new Error('The listener did not open a WebSocket.');
	return socket;
}

function flush(): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, 0);
	});
}

async function startListener(
	state: FakeState,
): Promise<{ listener: DiscordGatewayListener; socket: FakeWebSocket }> {
	const listener = new DiscordGatewayListener<Cloudflare.Env>(
		state as unknown as DurableObjectState,
		{} as Cloudflare.Env,
	);
	await state.pending;
	const socket = lastSocket();
	socket.open();
	return { listener, socket };
}

describe('DiscordGatewayListener session restore', () => {
	beforeEach(() => {
		FakeWebSocket.instances.length = 0;
		vi.stubGlobal('WebSocket', FakeWebSocket);
		vi.spyOn(console, 'debug').mockImplementation(() => {});
		vi.spyOn(console, 'info').mockImplementation(() => {});
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.spyOn(console, 'error').mockImplementation(() => {});
		server.use(
			http.get('https://discord.com/api/gateway', () =>
				HttpResponse.json({ url: GATEWAY_URL }),
			),
		);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('identifies when no session is stored', async () => {
		const state = new FakeState();
		const { socket } = await startListener(state);

		socket.receive(helloFrame());
		await flush();

		expect(socket.opcodes()).toEqual([GatewayOpcodes.Identify]);
		expect(socket.url.startsWith('wss://gateway.discord.gg/')).toBe(true);
	});

	it('resumes the stored session after the Durable Object restarts', async () => {
		// First lifetime: connect, then receive `Ready` so the session is persisted.
		const firstState = new FakeState();
		const { socket: firstSocket } = await startListener(firstState);

		firstSocket.receive(helloFrame());
		await flush();
		expect(firstSocket.opcodes()).toEqual([GatewayOpcodes.Identify]);

		firstSocket.receive(readyFrame());
		await flush();

		const stored = firstState.storage.values.get('session') as
			| { sessionId?: string }
			| undefined;
		expect(stored?.sessionId).toBe(SESSION_ID);

		// Second lifetime: a new Durable Object instance reads the same storage.
		const restartedState = new FakeState(firstState.storage);
		const { socket: secondSocket } = await startListener(restartedState);

		secondSocket.receive(helloFrame());
		await flush();

		expect(secondSocket.opcodes()).toEqual([GatewayOpcodes.Resume]);
		expect(secondSocket.url.startsWith(RESUME_URL)).toBe(true);

		const resume = JSON.parse(secondSocket.sent[0] ?? '{}') as {
			d?: { session_id?: string; seq?: number };
		};
		expect(resume.d?.session_id).toBe(SESSION_ID);
		expect(resume.d?.seq).toBe(1);
	});
});
