import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import {
	GatewayCloseCodes,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { assert, beforeEach, describe, it, vi } from 'vite-plus/test';
import type { MockInstance } from 'vite-plus/test';
import { z } from 'zod';

import { DiscordGateway } from '#/gateway.ts';
import type { GatewayHealth } from '#/gateway.ts';
import type { GatewayPayload } from '#/schemas/discord.ts';
import type { Status } from '#/schemas/utils.ts';
import { server } from '#/tests/mocks/server.ts';
import type { TestRichPresence } from '#/tests/worker.ts';
import { RichPresenceDispatchType, RichPresenceOpCodes } from '#/utils/protocol.ts';

const GATEWAY_URL = 'wss://gateway.test';

const FrameSchema = z.object({
	d: z.unknown().optional(),
	op: z.number(),
	t: z.string().optional(),
});

type Frame = z.infer<typeof FrameSchema>;

interface Gateway {
	/**
	 * Dispatches an event on the gateway socket of the Durable Object
	 */
	dispatch: (event: Event) => void;
	/**
	 * The `readyState` that each new connection starts in
	 */
	readyState: number;
	/**
	 * Frames the Durable Object sent to the gateway, in order
	 */
	received: Array<Frame>;
	/**
	 * Sends raw data from the gateway to the Durable Object
	 */
	send: (data: string | ArrayBuffer) => void;
	/**
	 * The `resume_gateway_url` or gateway URL each connection was opened with
	 */
	urls: Array<string>;
}

function parseFrame(data: unknown): Frame {
	assert(typeof data === 'string', 'The frame is a string');
	return FrameSchema.parse(JSON.parse(data));
}

/**
 * Stubs the Discord Gateway: the URL lookup and the WebSocket it points at.
 *
 * The socket is a stand-in for the global `WebSocket`, because the Durable Object opens
 * its connection with `new WebSocket()`.
 */
function createGateway(): Gateway {
	const gateway: Gateway = {
		dispatch: () => {
			assert.fail('The Durable Object has not connected to the gateway');
		},
		readyState: WebSocket.OPEN,
		received: [],
		send: () => {
			assert.fail('The Durable Object has not connected to the gateway');
		},
		urls: [],
	};

	class GatewaySocket extends EventTarget {
		static readonly OPEN = WebSocket.OPEN;
		readyState: number = gateway.readyState;

		constructor(url: string) {
			super();

			gateway.urls.push(url);
			gateway.dispatch = (event): void => {
				this.dispatchEvent(event);
			};
			gateway.send = (data): void => {
				this.dispatchEvent(new MessageEvent('message', { data }));
			};
		}

		send(data: unknown): void {
			gateway.received.push(parseFrame(data));
		}

		close(): void {
			this.readyState = WebSocket.CLOSED;
			this.dispatchEvent(new CloseEvent('close', { code: 1_000 }));
		}
	}

	server.use(
		http.get('https://discord.com/api/gateway', () =>
			HttpResponse.json({ url: GATEWAY_URL }),
		),
	);
	vi.stubGlobal('WebSocket', GatewaySocket);

	return gateway;
}

let instanceCount = 0;

/**
 * Starts a rich presence instance in its own Durable Object, and waits for its gateway
 * connection.
 */
async function startRichPresence(
	gateway: Gateway,
): Promise<DurableObjectStub<TestRichPresence>> {
	instanceCount += 1;
	const stub = env.PRESENCE.getByName(`instance-${instanceCount}`);

	await stub.fetch('https://rich-presence.test/');
	await vi.waitFor(() => {
		assert(gateway.urls.length > 0, 'The Durable Object connected to the gateway');
	});

	return stub;
}

/**
 * Gateway that keeps the base `onStartup` and `onDispatch` hooks, and sets no token
 */
class BareGateway extends DiscordGateway {}

/**
 * Gateway that must not hold a gateway session
 */
class DisabledGateway extends DiscordGateway {
	protected override get gatewayEnabled(): boolean {
		return false;
	}
}

/**
 * Gateway whose dispatch handler always fails
 */
class FailingGateway extends DiscordGateway {
	override async onDispatch(): Promise<void> {
		throw new Error('dispatch failed');
	}
}

/**
 * Starts a gateway of another class inside the Durable Object of a rich presence
 * instance, and waits for its startup to finish. The gateway socket then belongs to the
 * new gateway when it opens one.
 */
async function startGateway(
	stub: DurableObjectStub<TestRichPresence>,
	Gateway: new (state: DurableObjectState, env: Cloudflare.Env) => DiscordGateway,
): Promise<void> {
	await runInDurableObject(stub, (_instance, state) => {
		const started = new Gateway(state, env);
		assert(started, 'The gateway started');
	});
	// A request waits for the startup that blocks the Durable Object.
	await readHealth(stub);
}

/**
 * Sends raw data from the gateway to the Durable Object.
 *
 * The stubbed socket lives in the Durable Object under test, so the data is sent from
 * inside it. Sent from the test, the Durable Object would handle it in the test's I/O
 * context.
 */
async function sendData(
	stub: DurableObjectStub<TestRichPresence>,
	gateway: Gateway,
	data: string | ArrayBuffer,
): Promise<void> {
	await runInDurableObject(stub, () => {
		gateway.send(data);
	});
}

/**
 * Sends a JSON frame from the gateway to the Durable Object.
 */
async function sendFrame(
	stub: DurableObjectStub<TestRichPresence>,
	gateway: Gateway,
	frame: unknown,
): Promise<void> {
	await sendData(stub, gateway, JSON.stringify(frame));
}

/**
 * Closes the gateway socket from the side of Discord, and waits until the Durable Object
 * has handled it.
 */
async function closeGateway(
	stub: DurableObjectStub<TestRichPresence>,
	gateway: Gateway,
	code: number,
): Promise<void> {
	await runInDurableObject(stub, () => {
		gateway.dispatch(new CloseEvent('close', { code }));
	});
	// A request waits for the storage operations of the close handler.
	await readHealth(stub);
}

async function readHealth(
	stub: DurableObjectStub<TestRichPresence>,
): Promise<GatewayHealth> {
	const response = await stub.fetch('https://rich-presence.test/');
	return response.json<GatewayHealth>();
}

function createHello(): GatewayPayload {
	return {
		d: {
			_trace: [],
			heartbeat_interval: 45_000,
		},
		op: GatewayOpcodes.Hello,
		s: null,
		t: null,
	};
}

function createReady(sequence: number): GatewayPayload {
	return {
		d: {
			_trace: [],
			resume_gateway_url: 'wss://resume.gateway.test',
			session_id: 'session-1',
		},
		op: GatewayOpcodes.Dispatch,
		s: sequence,
		t: GatewayDispatchEvents.Ready,
	};
}

function createPresenceUpdate(
	sequence: number,
	status: Status = 'online',
): GatewayPayload {
	return {
		d: {
			activities: [],
			client_status: {
				desktop: status,
			},
			status,
			user: {
				id: '42',
			},
		},
		op: GatewayOpcodes.Dispatch,
		s: sequence,
		t: GatewayDispatchEvents.PresenceUpdate,
	};
}

/**
 * Opens a client WebSocket on the Durable Object, and collects the frames it receives.
 */
async function connectClient(
	stub: DurableObjectStub<TestRichPresence>,
): Promise<{ frames: Array<Frame>; socket: WebSocket }> {
	const response = await stub.fetch('https://rich-presence.test/socket', {
		headers: {
			Upgrade: 'websocket',
		},
	});
	const socket = response.webSocket;
	assert(socket, 'The Durable Object upgraded the request');

	const frames: Array<Frame> = [];
	socket.addEventListener('message', (event) => {
		frames.push(parseFrame(event.data));
	});
	socket.accept();

	return { frames, socket };
}

function createConsoleSpy(level: 'debug' | 'error' | 'info' | 'warn'): MockInstance {
	return vi.spyOn(console, level).mockImplementation(() => {});
}

let errorLog: MockInstance;

beforeEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	createConsoleSpy('debug');
	createConsoleSpy('info');
	createConsoleSpy('warn');
	errorLog = createConsoleSpy('error');
});

describe('DiscordGateway', () => {
	it('connects to the gateway URL the Discord API returns', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		expect(gateway.urls).toEqual([`${GATEWAY_URL}/?v=10&encoding=json`]);
		await expect(readHealth(stub)).resolves.toEqual({
			connected: true,
			lastSequence: null,
			sessionId: null,
		});
	});

	it('identifies with the bot token after `Hello`', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, createHello());

		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				expect.objectContaining({
					d: expect.objectContaining({ token: 'test-token' }),
					op: GatewayOpcodes.Identify,
				}),
			]);
		});
	});

	it('tracks the session and sequence from `Ready`', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, createReady(1));

		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toEqual({
				connected: true,
				lastSequence: 1,
				sessionId: 'session-1',
			});
		});
	});

	it('sends a heartbeat with the last sequence when its alarm runs', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, createHello());
		await sendFrame(stub, gateway, createReady(7));
		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({ lastSequence: 7 });
		});

		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);

		await vi.waitFor(() => {
			expect(gateway.received).toContainEqual({
				d: 7,
				op: GatewayOpcodes.Heartbeat,
			});
		});
	});

	it('answers a `Heartbeat` request immediately', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, {
			d: null,
			op: GatewayOpcodes.Heartbeat,
			s: null,
			t: null,
		});

		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				{
					d: null,
					op: GatewayOpcodes.Heartbeat,
				},
			]);
		});
	});

	it('keeps the sequence in sync for a dispatch it does not model', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, {
			d: {},
			op: GatewayOpcodes.Dispatch,
			s: 12,
			t: GatewayDispatchEvents.TypingStart,
		});

		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({ lastSequence: 12 });
		});
		expect(errorLog).not.toHaveBeenCalled();
	});

	it('reports a malformed frame without dropping the connection', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendData(stub, gateway, '{invalid');

		await vi.waitFor(() => {
			expect(errorLog).toHaveBeenCalledTimes(1);
		});
		await expect(readHealth(stub)).resolves.toMatchObject({ connected: true });
	});

	it.for([
		{
			frame: {
				d: false,
				op: GatewayOpcodes.InvalidSession,
				s: null,
				t: null,
			},
			name: 'an invalid session',
		},
		{
			frame: {
				op: GatewayOpcodes.Reconnect,
			},
			name: 'a reconnect request',
		},
	])('closes the gateway socket on $name', async ({ frame }, { expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, frame);

		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({ connected: false });
		});
	});
	it('resumes the session when the gateway says `Hello` again', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, createReady(3));
		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({
				sessionId: 'session-1',
			});
		});
		await sendFrame(stub, gateway, createHello());

		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				{
					d: {
						seq: 3,
						session_id: 'session-1',
						token: 'test-token',
					},
					op: GatewayOpcodes.Resume,
				},
			]);
		});
	});

	it('accepts `HeartbeatAck` and `Resumed` without replying', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, {
			d: null,
			op: GatewayOpcodes.HeartbeatAck,
			s: null,
			t: null,
		});
		await sendFrame(stub, gateway, {
			d: {
				_trace: [],
			},
			op: GatewayOpcodes.Dispatch,
			s: 4,
			t: GatewayDispatchEvents.Resumed,
		});

		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({ lastSequence: 4 });
		});
		expect(gateway.received).toEqual([]);
		expect(errorLog).not.toHaveBeenCalled();
	});

	it('keeps the heartbeat cadence after a `Heartbeat` request', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, createHello());
		await sendFrame(stub, gateway, {
			d: null,
			op: GatewayOpcodes.Heartbeat,
			s: null,
			t: null,
		});

		await vi.waitFor(() => {
			expect(gateway.received).toContainEqual({
				d: null,
				op: GatewayOpcodes.Heartbeat,
			});
		});
		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);
	});

	it('reconnects when its alarm runs after the gateway socket closed', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, {
			op: GatewayOpcodes.Reconnect,
		});
		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({ connected: false });
		});

		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);

		expect(gateway.urls).toHaveLength(2);
		expect(gateway.received).toEqual([]);
		await expect(readHealth(stub)).resolves.toMatchObject({ connected: true });
	});

	it.for([
		{ code: GatewayCloseCodes.AuthenticationFailed, name: 'a wrong token' },
		{ code: GatewayCloseCodes.DisallowedIntents, name: 'a disallowed intent' },
	])('does not reconnect after $name', async ({ code }, { expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await sendFrame(stub, gateway, createHello());

		await closeGateway(stub, gateway, code);

		await expect(runDurableObjectAlarm(stub)).resolves.toBe(false);
		expect(gateway.urls).toHaveLength(1);
		expect(errorLog).toHaveBeenCalledTimes(1);
	});

	it('resumes on the resume URL after the connection drops', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await sendFrame(stub, gateway, createReady(3));

		await closeGateway(stub, gateway, 1_006);
		await runDurableObjectAlarm(stub);
		await sendFrame(stub, gateway, createHello());

		expect(gateway.urls[1]).toContain('wss://resume.gateway.test');
		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				expect.objectContaining({ op: GatewayOpcodes.Resume }),
			]);
		});
	});

	it.for([
		{
			end: async (
				stub: DurableObjectStub<TestRichPresence>,
				gateway: Gateway,
			): Promise<void> => {
				await sendFrame(stub, gateway, {
					d: false,
					op: GatewayOpcodes.InvalidSession,
					s: null,
					t: null,
				});
			},
			name: 'Discord invalidates the session',
		},
		{
			end: async (
				stub: DurableObjectStub<TestRichPresence>,
				gateway: Gateway,
			): Promise<void> => {
				await closeGateway(stub, gateway, GatewayCloseCodes.InvalidSeq);
			},
			name: 'Discord rejects the sequence',
		},
		{
			end: async (
				stub: DurableObjectStub<TestRichPresence>,
				gateway: Gateway,
			): Promise<void> => {
				await closeGateway(stub, gateway, 1_006);
				await runDurableObjectAlarm(stub);
				await closeGateway(stub, gateway, 1_006);
			},
			name: 'the resume URL does not answer',
		},
	])('starts a new session when $name', async ({ end }, { expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await sendFrame(stub, gateway, createReady(3));

		await end(stub, gateway);
		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toEqual({
				connected: false,
				lastSequence: null,
				sessionId: null,
			});
		});
		await runDurableObjectAlarm(stub);
		await sendFrame(stub, gateway, createHello());

		expect(gateway.urls.at(-1)).toContain(GATEWAY_URL);
		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				expect.objectContaining({ op: GatewayOpcodes.Identify }),
			]);
		});
	});

	it('keeps sending heartbeats', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await sendFrame(stub, gateway, createHello());

		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);
		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);

		expect(gateway.received.slice(1)).toEqual([
			{ d: null, op: GatewayOpcodes.Heartbeat },
			{ d: null, op: GatewayOpcodes.Heartbeat },
		]);
	});

	it('waits when its alarm runs while the gateway socket connects', async ({
		expect,
	}) => {
		const gateway = createGateway();
		gateway.readyState = WebSocket.CONNECTING;
		const stub = await startRichPresence(gateway);
		await runInDurableObject(stub, async (_instance, state) => {
			await state.storage.setAlarm(Date.now() + 60_000);
		});

		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);

		expect(gateway.urls).toHaveLength(1);
		expect(gateway.received).toEqual([]);
	});

	it('leaves the next heartbeat to `Hello` when its alarm runs before it', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await runInDurableObject(stub, async (_instance, state) => {
			await state.storage.setAlarm(Date.now() + 60_000);
		});

		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);

		expect(gateway.received).toEqual([{ d: null, op: GatewayOpcodes.Heartbeat }]);
		await expect(runDurableObjectAlarm(stub)).resolves.toBe(false);
	});

	it('does not reconnect from its alarm when the gateway is disabled', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await runInDurableObject(stub, async (_instance, state) => {
			const disabled = new DisabledGateway(state, env);
			// oxlint-disable-next-line typescript/no-deprecated -- The runtime calls this handler, and only on the instance it created.
			await disabled.alarm();
		});

		expect(gateway.urls).toHaveLength(1);
	});

	it('reports a gateway frame that is not a string', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendData(stub, gateway, new ArrayBuffer(1));

		await vi.waitFor(() => {
			expect(errorLog).toHaveBeenCalledTimes(1);
		});
	});

	it('logs when the gateway socket opens', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		const infoLog = createConsoleSpy('info');

		await runInDurableObject(stub, () => {
			gateway.dispatch(new Event('open'));
		});

		expect(infoLog).toHaveBeenCalledWith(
			expect.any(String),
			'Gateway connection established',
		);
	});

	it('reports an error on the gateway socket', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await runInDurableObject(stub, () => {
			gateway.dispatch(new Event('error'));
		});

		expect(errorLog).toHaveBeenCalledTimes(1);
		await expect(readHealth(stub)).resolves.toMatchObject({ connected: true });
	});

	it('ignores a frame it does not model that has no sequence', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		const debugLog = createConsoleSpy('debug');

		await sendFrame(stub, gateway, { op: 99 });

		await vi.waitFor(() => {
			expect(debugLog).toHaveBeenCalledTimes(1);
		});
		expect(errorLog).not.toHaveBeenCalled();
		await expect(readHealth(stub)).resolves.toMatchObject({ lastSequence: null });
	});

	it('resumes the stored session after a restart', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await sendFrame(stub, gateway, createReady(7));
		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({ lastSequence: 7 });
		});

		await startGateway(stub, BareGateway);
		await sendFrame(stub, gateway, createHello());

		expect(gateway.urls.at(-1)).toContain('wss://resume.gateway.test');
		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				{
					d: {
						seq: 7,
						session_id: 'session-1',
						token: '',
					},
					op: GatewayOpcodes.Resume,
				},
			]);
		});
	});

	it.for([
		{ minutes: 3, name: 'resumes', opcode: GatewayOpcodes.Resume },
		{ minutes: 5, name: 'does not resume', opcode: GatewayOpcodes.Identify },
	])(
		'$name a session that was last active $minutes minutes ago',
		async ({ minutes, opcode }, { expect }) => {
			const gateway = createGateway();
			const stub = await startRichPresence(gateway);
			await sendFrame(stub, gateway, createHello());
			await sendFrame(stub, gateway, createReady(7));
			await vi.waitFor(async () => {
				await expect(readHealth(stub)).resolves.toMatchObject({
					lastSequence: 7,
				});
			});

			// The alarm sends a heartbeat, which is the last activity of the session.
			const now = Date.now();
			const clock = vi.spyOn(Date, 'now').mockReturnValue(now - minutes * 60_000);
			await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);
			clock.mockReturnValue(now);

			await startGateway(stub, BareGateway);
			gateway.received.length = 0;
			await sendFrame(stub, gateway, createHello());

			await vi.waitFor(() => {
				expect(gateway.received).toEqual([
					expect.objectContaining({ op: opcode }),
				]);
			});
		},
	);

	it('does not restore a session that Discord invalidated', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await sendFrame(stub, gateway, createReady(7));
		await sendFrame(stub, gateway, {
			d: false,
			op: GatewayOpcodes.InvalidSession,
			s: null,
			t: null,
		});
		await vi.waitFor(async () => {
			await expect(readHealth(stub)).resolves.toMatchObject({ connected: false });
		});

		await startGateway(stub, BareGateway);

		expect(gateway.urls).toHaveLength(2);
		expect(gateway.urls[1]).toContain(GATEWAY_URL);
	});

	it('identifies again when the stored session is not valid', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await runInDurableObject(stub, async (_instance, state) => {
			await state.storage.put('session', { sessionId: 'session-1' });
		});

		await startGateway(stub, BareGateway);
		await sendFrame(stub, gateway, createHello());

		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				expect.objectContaining({ op: GatewayOpcodes.Identify }),
			]);
		});
	});

	it('resumes a stored session that has no sequence from sequence 0', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await runInDurableObject(stub, async (_instance, state) => {
			await state.storage.put('session', {
				lastActiveAt: Date.now(),
				lastSequence: null,
				resumeUrl: 'wss://resume.gateway.test',
				sessionId: 'session-1',
			});
		});

		await startGateway(stub, BareGateway);
		await sendFrame(stub, gateway, createHello());

		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				{
					d: {
						seq: 0,
						session_id: 'session-1',
						token: '',
					},
					op: GatewayOpcodes.Resume,
				},
			]);
		});
	});

	it('reports a dispatch that its handler fails on', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await startGateway(stub, FailingGateway);

		await sendFrame(stub, gateway, createReady(1));

		await vi.waitFor(() => {
			expect(errorLog).toHaveBeenCalledWith(
				expect.any(String),
				'Error handling message',
				expect.objectContaining({
					cause: expect.objectContaining({ message: 'dispatch failed' }),
				}),
			);
		});
	});

	it('identifies and resumes with an empty token when none is set', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await startGateway(stub, BareGateway);

		await sendFrame(stub, gateway, createHello());
		await sendFrame(stub, gateway, createReady(2));
		await sendFrame(stub, gateway, createHello());

		await vi.waitFor(() => {
			expect(gateway.received).toEqual([
				expect.objectContaining({
					d: expect.objectContaining({ token: '' }),
					op: GatewayOpcodes.Identify,
				}),
				{
					d: {
						seq: 2,
						session_id: 'session-1',
						token: '',
					},
					op: GatewayOpcodes.Resume,
				},
			]);
		});
		expect(errorLog).not.toHaveBeenCalled();
	});

	it('does not connect when the gateway is disabled', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await startGateway(stub, DisabledGateway);

		expect(gateway.urls).toHaveLength(1);
	});

	it('schedules a retry when the gateway socket cannot be opened', async ({
		expect,
	}) => {
		const gateway = createGateway();
		vi.stubGlobal(
			'WebSocket',
			vi.fn(function openSocket() {
				throw new Error('connection refused');
			}),
		);
		instanceCount += 1;
		const stub = env.PRESENCE.getByName(`instance-${instanceCount}`);

		await expect(readHealth(stub)).resolves.toMatchObject({ connected: false });
		expect(gateway.urls).toEqual([]);
		expect(errorLog).toHaveBeenCalledTimes(1);

		const recovered = createGateway();
		await expect(runDurableObjectAlarm(stub)).resolves.toBe(true);
		expect(recovered.urls).toHaveLength(1);
	});
});

describe('DiscordRichPresence', () => {
	it('stores the presence of a user, with the member metadata it has seen', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);

		await sendFrame(stub, gateway, {
			d: {
				user: {
					avatar: 'hash',
					global_name: 'Test User',
					id: '42',
					username: 'test',
				},
			},
			op: GatewayOpcodes.Dispatch,
			s: 1,
			t: GatewayDispatchEvents.GuildMemberUpdate,
		});
		await sendFrame(stub, gateway, createPresenceUpdate(2, 'idle'));

		await vi.waitFor(async () => {
			const presence = await stub.getPresence('42');

			expect(presence).toMatchObject({
				activeOn: {
					desktop: true,
					mobile: false,
					web: false,
				},
				status: {
					code: 'idle',
					message: 'Idle',
				},
				user: {
					id: '42',
					name: 'Test User',
					username: 'test',
				},
			});
		});
	});

	it('returns `null` for a user it has no presence for', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());

		const presence = await runInDurableObject(stub, async (instance) =>
			instance.getPresence('unknown'),
		);

		expect(presence).toBeNull();
	});

	it('greets a client with `Hello`, then sends the stored state on `Initialize`', async ({
		expect,
	}) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);

		client.socket.send(
			JSON.stringify({
				d: {
					subscribeToUserId: '42',
				},
				op: RichPresenceOpCodes.Initialize,
			}),
		);

		await vi.waitFor(() => {
			expect(client.frames).toEqual([
				{
					d: {
						heartbeatInterval: 30_000,
					},
					op: RichPresenceOpCodes.Hello,
				},
				{
					d: null,
					op: RichPresenceOpCodes.Dispatch,
					t: RichPresenceDispatchType.InitState,
				},
			]);
		});
	});

	it('echoes a client heartbeat', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);

		client.socket.send(JSON.stringify({ op: RichPresenceOpCodes.Heartbeat }));

		await vi.waitFor(() => {
			expect(client.frames).toContainEqual({ op: RichPresenceOpCodes.Heartbeat });
		});
	});

	it('reports a client message it cannot parse', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);

		client.socket.send('{invalid');

		await vi.waitFor(() => {
			expect(errorLog).toHaveBeenCalledTimes(1);
		});
	});

	it('reports a client message from a socket whose attachment it cannot read', async ({
		expect,
	}) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);
		await runInDurableObject(stub, (_instance, state) => {
			for (const socket of state.getWebSockets()) socket.serializeAttachment({});
		});

		client.socket.send(JSON.stringify({ op: RichPresenceOpCodes.Heartbeat }));

		await vi.waitFor(() => {
			expect(errorLog).toHaveBeenCalledWith(
				expect.any(String),
				'Invalid client WebSocket message',
				expect.anything(),
			);
		});
		expect(client.frames).toHaveLength(1);
	});

	it('reports a client message that it fails to handle', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);

		// The subscription does not fit in the 16 KiB that a socket attachment holds.
		client.socket.send(
			JSON.stringify({
				d: {
					subscribeToUserId: '4'.repeat(16_384),
				},
				op: RichPresenceOpCodes.Initialize,
			}),
		);

		await vi.waitFor(() => {
			expect(errorLog).toHaveBeenCalledWith(
				expect.any(String),
				'Error handling client WebSocket message',
				expect.anything(),
			);
		});
	});

	it('broadcasts a presence update only to the clients subscribed to that user', async ({
		expect,
	}) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		const subscribed = await connectClient(stub);
		const other = await connectClient(stub);

		subscribed.socket.send(
			JSON.stringify({
				d: {
					subscribeToUserId: '42',
				},
				op: RichPresenceOpCodes.Initialize,
			}),
		);
		other.socket.send(
			JSON.stringify({
				d: {
					subscribeToUserId: '7',
				},
				op: RichPresenceOpCodes.Initialize,
			}),
		);
		await vi.waitFor(() => {
			expect(subscribed.frames).toHaveLength(2);
			expect(other.frames).toHaveLength(2);
		});

		await sendFrame(stub, gateway, createPresenceUpdate(1));

		await vi.waitFor(() => {
			expect(subscribed.frames[2]).toMatchObject({
				d: {
					status: {
						code: 'online',
					},
				},
				op: RichPresenceOpCodes.Dispatch,
				t: RichPresenceDispatchType.PresenceUpdate,
			});
		});
		expect(other.frames).toHaveLength(2);
	});

	it('ignores a client frame that only the Durable Object sends', async ({
		expect,
	}) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);

		client.socket.send(
			JSON.stringify({
				d: {
					heartbeatInterval: 1,
				},
				op: RichPresenceOpCodes.Hello,
			}),
		);
		client.socket.send(
			JSON.stringify({
				op: RichPresenceOpCodes.Heartbeat,
			}),
		);

		await vi.waitFor(() => {
			expect(client.frames).toHaveLength(2);
		});
		expect(client.frames[1]).toEqual({ op: RichPresenceOpCodes.Heartbeat });
		expect(errorLog).not.toHaveBeenCalled();
	});

	it('reports a client it cannot broadcast to', async ({ expect }) => {
		const gateway = createGateway();
		const stub = await startRichPresence(gateway);
		await connectClient(stub);
		await runInDurableObject(stub, (_instance, state) => {
			for (const socket of state.getWebSockets()) socket.serializeAttachment({});
		});

		await sendFrame(stub, gateway, createPresenceUpdate(1));

		await vi.waitFor(() => {
			expect(errorLog).toHaveBeenCalledWith(
				expect.any(String),
				'Error broadcasting to client',
				expect.anything(),
			);
		});
	});

	it('closes a client socket that errors', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());

		const closed = await runInDurableObject(stub, async (instance) => {
			const { 0: clientSocket, 1: serverSocket } = new WebSocketPair();
			clientSocket.accept();
			serverSocket.accept();
			const close = new Promise<CloseEvent>((resolve) => {
				clientSocket.addEventListener('close', resolve);
			});

			// oxlint-disable-next-line typescript/no-deprecated -- The runtime calls this handler when a client socket errors, which a test cannot trigger.
			instance.webSocketError(serverSocket, new Error('socket failed'));

			const { code, reason } = await close;
			return { code, reason };
		});

		expect(closed).toEqual({ code: 1_011, reason: 'Internal error' });
		expect(errorLog).toHaveBeenCalledTimes(1);
	});

	it('refuses to start without a bot token', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());

		await runInDurableObject(stub, (instance) => {
			instance.token = '';

			// oxlint-disable-next-line typescript/no-deprecated -- The gateway calls this hook while the Durable Object starts, where a failure would break the instance under test.
			expect(instance.onStartup.bind(instance)).toThrow(
				'No or invalid bot token provided.',
			);
		});
	});

	it('ignores a client message that is not a string', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);
		const warnLog = createConsoleSpy('warn');

		client.socket.send(new ArrayBuffer(1));

		await vi.waitFor(() => {
			expect(warnLog).toHaveBeenCalledTimes(1);
		});
		expect(client.frames).toHaveLength(1);
	});

	it('closes its side of a client socket that closes', async ({ expect }) => {
		const stub = await startRichPresence(createGateway());
		const client = await connectClient(stub);
		const closed = new Promise<CloseEvent>((resolve) => {
			client.socket.addEventListener('close', resolve);
		});

		client.socket.close(1_000, 'done');

		await expect(closed).resolves.toMatchObject({ code: 1_000 });
	});
});
