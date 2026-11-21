import { GatewayOpcodes } from 'discord-api-types/v10';
import { ws } from 'msw/ws';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { DiscordGatewayListener } from '#/listener.ts';
import { server } from '#/tests/mocks/server.ts';

vi.mock('cloudflare:workers', () => ({
	DurableObject: class {
		ctx: unknown;
		env: unknown;

		constructor(ctx: unknown, env: unknown) {
			this.ctx = ctx;
			this.env = env;
		}
	},
}));

const GATEWAY_URL = 'wss://gateway.test';
const RESUME_URL = 'wss://resume.gateway.test';

interface GatewayFrame {
	d: unknown;
	op: number;
}

interface MockGateway {
	ack: boolean;
	close: (code: number) => void;
	closeCodes: Array<number>;
	connections: Array<string>;
	frames: Array<GatewayFrame>;
	invalidateResume: boolean;
	refuse: boolean;
}

/**
 * Mock both gateway URLs with a server that sends `Hello` (without `_trace`)
 * on connect, answers `Identify` with `Ready`, answers `Resume` with
 * `Resumed` or a non-resumable `Invalid Session`, and acknowledges heartbeats
 * while `ack` is true. While `refuse` is true it closes every new connection.
 */
function mockGateway(): MockGateway {
	const links = [ws.link(GATEWAY_URL), ws.link(RESUME_URL)];
	const gateway: MockGateway = {
		ack: true,
		close: (code) => {
			for (const link of links)
				for (const client of link.clients) client.close(code);
		},
		closeCodes: [],
		connections: [],
		frames: [],
		invalidateResume: false,
		refuse: false,
	};

	server.use(
		...links.map((link) =>
			link.addEventListener('connection', ({ client }) => {
				const send = (frame: GatewayFrame & { s?: number; t?: string }): void =>
					client.send(JSON.stringify({ s: null, t: null, ...frame }));
				gateway.connections.push(client.url.origin);
				if (gateway.refuse) return client.close(4000);

				send({ d: { heartbeat_interval: 41_250 }, op: GatewayOpcodes.Hello });

				client.addEventListener('close', (event) => {
					gateway.closeCodes.push(event.code);
				});

				client.addEventListener('message', (event) => {
					const frame = JSON.parse(String(event.data)) as GatewayFrame;
					gateway.frames.push(frame);

					switch (frame.op) {
						case GatewayOpcodes.Identify:
							return send({
								d: {
									resume_gateway_url: RESUME_URL,
									session_id: 'session-1',
								},
								op: GatewayOpcodes.Dispatch,
								s: 1,
								t: 'READY',
							});
						case GatewayOpcodes.Resume:
							if (gateway.invalidateResume)
								return send({
									d: false,
									op: GatewayOpcodes.InvalidSession,
								});
							return send({
								d: {},
								op: GatewayOpcodes.Dispatch,
								s: 100,
								t: 'RESUMED',
							});
						case GatewayOpcodes.Heartbeat:
							if (gateway.ack)
								send({ d: null, op: GatewayOpcodes.HeartbeatAck });
					}
				});
			}),
		),
	);

	return gateway;
}

class TestListener extends DiscordGatewayListener<Record<string, never>> {
	override onStartup(): void {
		this.setToken('test-token');
	}
}

const HELLO_TIMEOUT_MS = 30_000;

const listeners: Array<TestListener> = [];

interface StartedListener {
	data: Map<string, unknown>;
	getAlarm: () => number | null;
	listener: TestListener;
	reconnectDelays: () => Array<number>;
	resetAlarms: () => void;
}

async function startListener(
	stored: Record<string, unknown> = {},
): Promise<StartedListener> {
	const data = new Map(Object.entries(stored));
	const alarmDelays: Array<number> = [];
	let alarm: number | null = null;
	let ready: Promise<unknown> = Promise.resolve();

	const state = {
		blockConcurrencyWhile: (callback: () => Promise<unknown>): Promise<unknown> =>
			(ready = callback()),
		storage: {
			delete: async (key: string) => data.delete(key),
			deleteAlarm: async () => {
				alarm = null;
			},
			get: async (key: string) => data.get(key),
			put: async (key: string, value: unknown) => {
				data.set(key, value);
			},
			setAlarm: async (time: number) => {
				alarm = time;
				alarmDelays.push(time - Date.now());
			},
		},
	};

	const listener = new TestListener(
		state as unknown as DurableObjectState,
		{},
		GATEWAY_URL,
	);
	listeners.push(listener);
	await ready;

	return {
		data,
		getAlarm: () => alarm,
		listener,
		/** Delays of the scheduled alarms, rounded to 100ms, leaving out `Hello` deadlines. */
		reconnectDelays: () =>
			alarmDelays
				.map((delay) => Math.round(delay / 100) * 100)
				.filter((delay) => delay !== HELLO_TIMEOUT_MS),
		resetAlarms: () => {
			alarmDelays.length = 0;
		},
	};
}

const opcodes = (gateway: MockGateway): Array<number> =>
	gateway.frames.map((frame) => frame.op);

const storedSession = (age: number): Record<string, unknown> => ({
	'gateway:session': {
		lastSequence: 42,
		resumeUrl: RESUME_URL,
		sessionId: 'stored-session',
		updatedAt: Date.now() - age,
	},
});

describe('DiscordGatewayListener', () => {
	let gateway: MockGateway;

	beforeEach(() => {
		for (const level of ['debug', 'error', 'info', 'warn'] as const)
			vi.spyOn(console, level).mockImplementation(() => {});

		gateway = mockGateway();
	});

	afterEach(async () => {
		gateway.refuse = true;
		gateway.close(1000);
		await vi.waitFor(() => {
			for (const listener of listeners)
				expect(listener.gatewayHealth.connected).toBe(false);
		});
		listeners.length = 0;
		vi.restoreAllMocks();
	});

	it('identifies and stores the session from `Ready`', async () => {
		const { data } = await startListener();

		await vi.waitFor(() => expect(data.get('gateway:session')).toBeDefined());

		expect(gateway.connections).toEqual([GATEWAY_URL]);
		expect(opcodes(gateway)).toEqual([GatewayOpcodes.Identify]);
		expect(data.get('gateway:session')).toEqual({
			lastSequence: 1,
			resumeUrl: RESUME_URL,
			sessionId: 'session-1',
			updatedAt: expect.any(Number),
		});
	});

	it('reconnects from the alarm and resumes after the gateway closes', async () => {
		const { data, listener, reconnectDelays, resetAlarms } = await startListener();
		await vi.waitFor(() => expect(data.get('gateway:session')).toBeDefined());

		resetAlarms();
		gateway.close(4000);
		await vi.waitFor(() => expect(reconnectDelays()).toEqual([1_000]));
		expect(listener.gatewayHealth.connected).toBe(false);

		await listener.alarm();

		await vi.waitFor(() => expect(opcodes(gateway)).toContain(GatewayOpcodes.Resume));
		expect(gateway.connections).toEqual([GATEWAY_URL, RESUME_URL]);
		expect(gateway.frames.at(-1)).toEqual({
			d: { seq: 1, session_id: 'session-1', token: 'test-token' },
			op: GatewayOpcodes.Resume,
		});
	});

	it('backs off between failed reconnects', async () => {
		const { data, listener, reconnectDelays, resetAlarms } = await startListener();
		await vi.waitFor(() => expect(data.get('gateway:session')).toBeDefined());

		resetAlarms();
		gateway.refuse = true;
		gateway.close(4000);

		for (let attempt = 1; attempt <= 3; attempt++) {
			await vi.waitFor(() => expect(reconnectDelays()).toHaveLength(attempt));
			await listener.alarm();
		}

		await vi.waitFor(() =>
			expect(reconnectDelays()).toEqual([1_000, 2_000, 4_000, 8_000]),
		);
		expect(gateway.connections).toHaveLength(4);
	});

	it('stops reconnecting after a fatal close code', async () => {
		const { data, getAlarm, listener } = await startListener();
		await vi.waitFor(() => expect(data.get('gateway:session')).toBeDefined());

		gateway.close(4004);

		await vi.waitFor(() => expect(listener.gatewayHealth.connected).toBe(false));
		await vi.waitFor(() => expect(getAlarm()).toBeNull());
	});

	it('resumes a stored session on startup', async () => {
		const { data } = await startListener(storedSession(60_000));

		await vi.waitFor(() => expect(opcodes(gateway)).toEqual([GatewayOpcodes.Resume]));

		expect(gateway.connections).toEqual([RESUME_URL]);
		expect(gateway.frames[0]?.d).toEqual({
			seq: 42,
			session_id: 'stored-session',
			token: 'test-token',
		});
		expect(data.get('gateway:session')).toMatchObject({
			sessionId: 'stored-session',
		});
	});

	it('identifies instead of resuming an expired stored session', async () => {
		const { data } = await startListener(storedSession(10 * 60_000));

		await vi.waitFor(() =>
			expect(opcodes(gateway)).toEqual([GatewayOpcodes.Identify]),
		);

		expect(gateway.connections).toEqual([GATEWAY_URL]);
		await vi.waitFor(() =>
			expect(data.get('gateway:session')).toMatchObject({ sessionId: 'session-1' }),
		);
	});

	it('starts a new session after a non-resumable `Invalid Session`', async () => {
		gateway.invalidateResume = true;
		const { data, getAlarm, listener } = await startListener(storedSession(0));

		await vi.waitFor(() => expect(data.has('gateway:session')).toBe(false));
		await vi.waitFor(() => expect(gateway.closeCodes).toEqual([1000]));
		expect(listener.gatewayHealth).toEqual({
			connected: false,
			lastSequence: null,
			sessionId: null,
		});
		expect(getAlarm()).not.toBeNull();

		await listener.alarm();

		await vi.waitFor(() =>
			expect(opcodes(gateway).at(-1)).toBe(GatewayOpcodes.Identify),
		);
		expect(gateway.connections).toEqual([RESUME_URL, GATEWAY_URL]);
	});

	it('keeps heartbeating while heartbeats are acknowledged', async () => {
		const { data, listener } = await startListener();
		await vi.waitFor(() => expect(data.get('gateway:session')).toBeDefined());

		await listener.alarm();
		await vi.waitFor(() =>
			expect(opcodes(gateway)).toEqual([
				GatewayOpcodes.Identify,
				GatewayOpcodes.Heartbeat,
			]),
		);
		await listener.alarm();
		await vi.waitFor(() => expect(opcodes(gateway)).toHaveLength(3));

		expect(gateway.closeCodes).toEqual([]);
		expect(listener.gatewayHealth.connected).toBe(true);
	});

	it('closes and resumes when a heartbeat is not acknowledged', async () => {
		const { data, getAlarm, listener } = await startListener();
		await vi.waitFor(() => expect(data.get('gateway:session')).toBeDefined());

		gateway.ack = false;
		await listener.alarm();
		await vi.waitFor(() =>
			expect(opcodes(gateway)).toContain(GatewayOpcodes.Heartbeat),
		);

		await listener.alarm();

		expect(listener.gatewayHealth.connected).toBe(false);
		expect(getAlarm()).not.toBeNull();
		await vi.waitFor(() => expect(gateway.closeCodes).toEqual([4000]));

		await listener.alarm();

		await vi.waitFor(() =>
			expect(opcodes(gateway).at(-1)).toBe(GatewayOpcodes.Resume),
		);
		expect(gateway.connections).toEqual([GATEWAY_URL, RESUME_URL]);
	});
});
