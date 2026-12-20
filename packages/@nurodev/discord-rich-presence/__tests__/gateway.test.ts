import {
	evictDurableObject,
	reset,
	runDurableObjectAlarm,
	runInDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import {
	GatewayCloseCodes,
	GatewayDispatchEvents,
	GatewayIntentBits,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import {
	GATEWAY_URL,
	HEARTBEAT_INTERVAL_MS,
	HELLO,
	MockGateway,
	RESUME_URL,
	SESSION_ID,
} from '#/tests/mocks/gateway.ts';
import type { MockConnection, MockGatewayOptions } from '#/tests/mocks/gateway.ts';
import { server } from '#/tests/mocks/server.ts';
import { TEST_TOKEN } from '#/tests/worker.ts';
import type { GatewayHost } from '#/tests/worker.ts';

const CONNECT_TIMEOUT_MS = 30_000;
const ONE_HOUR_MS = 3_600_000;
const RESUMABLE_CLOSE_CODE = 4_000;

const GATEWAY_SOCKET_URL = `${GATEWAY_URL}?v=10&encoding=json`;
const RESUME_SOCKET_URL = `${RESUME_URL}?v=10&encoding=json`;

type Stub = DurableObjectStub<GatewayHost>;

interface Connected {
	first: MockConnection;
	gateway: MockGateway;
	stub: Stub;
}

function createHost(): Stub {
	return env.GATEWAY_HOST.getByName(crypto.randomUUID());
}

/**
 * Moves the clock forward and runs the host's alarm, as the runtime would once the time
 * passed.
 */
async function elapse(stub: Stub, ms: number): Promise<void> {
	vi.advanceTimersByTime(ms);
	await runDurableObjectAlarm(stub);
}

/**
 * Starts a host on a mock gateway, and resolves once its first connection is `READY`.
 */
async function connect(options?: MockGatewayOptions): Promise<Connected> {
	const stub = createHost();
	const gateway = new MockGateway(stub, options);
	await stub.start();
	const first = await gateway.connection(0);
	await vi.waitFor(async () => {
		const { sessionId } = await stub.health();
		if (sessionId === null) {
			throw new Error('The gateway is not READY yet');
		}
	});

	return {
		first,
		gateway,
		stub,
	};
}

function presenceUpdate(sequence: number): object {
	return {
		d: {
			activities: [],
			client_status: { desktop: 'online' },
			status: 'online',
			user: { id: '1' },
		},
		op: GatewayOpcodes.Dispatch,
		s: sequence,
		t: GatewayDispatchEvents.PresenceUpdate,
	};
}

beforeEach(() => {
	vi.useFakeTimers({
		toFake: ['Date'],
	});
});

afterEach(async () => {
	vi.useRealTimers();
	await reset();
});

describe('Gateway', () => {
	it('reconnects after the gateway closes the socket', async ({ expect }) => {
		const { first, gateway, stub } = await connect();

		await first.close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 1_000);

		const second = await gateway.connection(1);
		const [resume] = await second.received(GatewayOpcodes.Resume);
		expect(resume?.d).toEqual({
			seq: 1,
			session_id: SESSION_ID,
			token: TEST_TOKEN,
		});
	});

	it('resumes the stored session at the resume URL after a restart', async ({
		expect,
	}) => {
		const { first, gateway, stub } = await connect();
		await first.send(presenceUpdate(2));
		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat);

		await evictDurableObject(stub);
		await stub.start();

		const second = await gateway.connection(1);
		const [resume] = await second.received(GatewayOpcodes.Resume);
		expect(second.url.href).toBe(RESUME_SOCKET_URL);
		expect(resume?.d).toEqual({
			seq: 2,
			session_id: SESSION_ID,
			token: TEST_TOKEN,
		});
	});
});

describe('Gateway connecting', () => {
	it('identifies at the URL from `GET /gateway`, with the API version and encoding', async ({
		expect,
	}) => {
		const { first } = await connect();

		const [identify] = await first.received(GatewayOpcodes.Identify);
		expect(first.url.href).toBe(GATEWAY_SOCKET_URL);
		expect(identify?.d).toEqual({
			intents:
				GatewayIntentBits.Guilds |
				GatewayIntentBits.GuildMembers |
				GatewayIntentBits.GuildPresences,
			properties: {
				browser: 'cf-durable-object',
				device: 'cf-durable-object',
				os: 'linux',
			},
			token: TEST_TOKEN,
		});
	});

	it('treats a gateway URL the WebSocket constructor rejects as a failed connect', async ({
		expect,
	}) => {
		const stub = createHost();
		const gateway = new MockGateway(stub);
		server.use(
			http.get(
				'https://discord.com/api/gateway',
				() => HttpResponse.json({ url: 'ftp://gateway.discord.test/' }),
				{ once: true },
			),
		);

		await stub.start();
		await expect
			.poll(async () => stub.health())
			.toMatchObject({ status: 'disconnected' });
		await elapse(stub, 1_000);

		const first = await gateway.connection(0);
		expect(first.url.href).toBe(GATEWAY_SOCKET_URL);
	});

	it('opens one connection however often it is started', async ({ expect }) => {
		const stub = createHost();
		const gateway = new MockGateway(stub);

		await Promise.all([stub.start(), stub.start(), stub.start()]);
		const first = await gateway.connection(0);
		await first.received(GatewayOpcodes.Identify);
		await stub.start();

		expect(gateway.connections).toHaveLength(1);
	});
});

describe('Gateway heartbeating', () => {
	it('sends the first heartbeat within one interval of `HELLO`, with the last sequence', async ({
		expect,
	}) => {
		const { first, stub } = await connect();

		await elapse(stub, HEARTBEAT_INTERVAL_MS);

		const [heartbeat] = await first.received(GatewayOpcodes.Heartbeat);
		expect(heartbeat?.d).toBe(1);
	});

	it('sends a `null` sequence before any frame carried one', async ({ expect }) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { ready: false });
		await stub.start();
		const first = await gateway.connection(0);
		await first.received(GatewayOpcodes.Identify);

		await elapse(stub, HEARTBEAT_INTERVAL_MS);

		const [heartbeat] = await first.received(GatewayOpcodes.Heartbeat);
		expect(heartbeat?.d).toBeNull();
	});

	it('keeps heartbeating while each heartbeat is acknowledged', async ({ expect }) => {
		const { first, stub } = await connect();

		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat);
		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat, 2);

		expect(first.closeCode).toBeNull();
	});

	it('closes a zombie connection resumably and resumes at once', async ({ expect }) => {
		const { first, gateway, stub } = await connect({ acknowledge: false });

		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat);
		await elapse(stub, HEARTBEAT_INTERVAL_MS);

		const closeCode = await first.closed();
		expect(closeCode).toBe(RESUMABLE_CLOSE_CODE);
		const second = await gateway.connection(1);
		const [resume] = await second.received(GatewayOpcodes.Resume);
		expect(resume?.d).toMatchObject({ seq: 1, session_id: SESSION_ID });
	});

	it('answers a heartbeat request at once', async ({ expect }) => {
		const { first } = await connect();

		await first.send({
			d: null,
			op: GatewayOpcodes.Heartbeat,
			s: null,
			t: null,
		});

		const [heartbeat] = await first.received(GatewayOpcodes.Heartbeat);
		expect(heartbeat?.d).toBe(1);
	});
});

describe('Gateway frames', () => {
	it('passes every dispatch other than `READY` and `RESUMED` to `onDispatch`', async ({
		expect,
	}) => {
		const { first, stub } = await connect();
		const guildCreate = {
			d: { id: '2' },
			op: GatewayOpcodes.Dispatch,
			s: 3,
			t: GatewayDispatchEvents.GuildCreate,
		};
		const guildMemberUpdate = {
			d: {
				user: {
					avatar: null,
					global_name: null,
					id: '1',
					username: 'nuro',
				},
			},
			op: GatewayOpcodes.Dispatch,
			s: 4,
			t: GatewayDispatchEvents.GuildMemberUpdate,
		};

		await first.send(presenceUpdate(2));
		await first.send(guildCreate);
		await first.send(guildMemberUpdate);

		await expect
			.poll(async () => stub.dispatches())
			.toEqual([presenceUpdate(2), guildCreate, guildMemberUpdate]);
	});

	it('tracks the sequence of frames it does not model, and ignores malformed ones', async ({
		expect,
	}) => {
		const { first, stub } = await connect();

		await first.send({
			d: {},
			op: GatewayOpcodes.Dispatch,
			s: 7,
			t: 'MESSAGE_CREATE',
		});
		await first.send('not json');
		await first.send({ op: 99 });
		await elapse(stub, HEARTBEAT_INTERVAL_MS);

		const [heartbeat] = await first.received(GatewayOpcodes.Heartbeat);
		expect(heartbeat?.d).toBe(7);
		const dispatches = await stub.dispatches();
		expect(dispatches).toEqual([]);
	});

	it('ignores frames before `HELLO`', async ({ expect }) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();
		const first = await gateway.connection(0);

		await first.send(presenceUpdate(5));
		await first.send(HELLO);
		await first.received(GatewayOpcodes.Identify);
		await first.send({
			d: null,
			op: GatewayOpcodes.Heartbeat,
			s: null,
			t: null,
		});

		const [heartbeat] = await first.received(GatewayOpcodes.Heartbeat);
		expect(heartbeat?.d).toBe(1);
		const dispatches = await stub.dispatches();
		expect(dispatches).toEqual([]);
	});

	it('ignores a repeated `HELLO`', async ({ expect }) => {
		const { first } = await connect();

		await first.send(HELLO);
		await first.send({
			d: null,
			op: GatewayOpcodes.Heartbeat,
			s: null,
			t: null,
		});
		await first.received(GatewayOpcodes.Heartbeat);

		expect(
			first.frames.filter((frame) => frame.op === GatewayOpcodes.Identify),
		).toHaveLength(1);
	});
});

describe('Gateway reconnect requests', () => {
	it('closes resumably and resumes at once from the latest sequence on `Reconnect`', async ({
		expect,
	}) => {
		const { first, gateway, stub } = await connect();

		await first.send(presenceUpdate(5));
		await first.send({
			d: null,
			op: GatewayOpcodes.Reconnect,
			s: null,
			t: null,
		});

		const closed = await first.closed();
		expect(closed).toBe(RESUMABLE_CLOSE_CODE);

		const second = await gateway.connection(1);
		const [resume] = await second.received(GatewayOpcodes.Resume);
		expect(second.url.href).toBe(RESUME_SOCKET_URL);
		expect(resume?.d).toMatchObject({
			seq: 5,
			session_id: SESSION_ID,
		});

		const health = await stub.health();
		expect(health).toMatchObject({ lastClose: null });
	});

	it.for([
		{
			opcode: GatewayOpcodes.Identify,
			resumable: false,
		},
		{
			opcode: GatewayOpcodes.Resume,
			resumable: true,
		},
	])(
		'reconnects 1 to 5 seconds after `InvalidSession` $resumable, sending opcode $opcode',
		async ({ opcode, resumable }, { expect }) => {
			const { first, gateway, stub } = await connect();

			await first.send({
				d: resumable,
				op: GatewayOpcodes.InvalidSession,
				s: null,
				t: null,
			});
			const closeCode = await first.closed();
			expect(closeCode).toBe(RESUMABLE_CLOSE_CODE);
			await elapse(stub, 999);
			expect(gateway.connections).toHaveLength(1);
			await elapse(stub, 4_001);

			const second = await gateway.connection(1);
			await second.received(opcode);
		},
	);
});

describe('Gateway close codes', () => {
	it.for([
		{ code: GatewayCloseCodes.AuthenticationFailed },
		{ code: GatewayCloseCodes.DisallowedIntents },
		{ code: GatewayCloseCodes.InvalidAPIVersion },
		{ code: GatewayCloseCodes.InvalidIntents },
		{ code: GatewayCloseCodes.InvalidShard },
		{ code: GatewayCloseCodes.ShardingRequired },
	])(
		'waits an hour after close code $code, then identifies afresh',
		async ({ code }, { expect }) => {
			const { first, gateway, stub } = await connect();

			await first.close(code);
			await elapse(stub, ONE_HOUR_MS - 1);
			expect(gateway.connections).toHaveLength(1);
			await elapse(stub, 1);

			const second = await gateway.connection(1);
			await second.received(GatewayOpcodes.Identify);
			expect(second.url.href).toBe(GATEWAY_SOCKET_URL);
		},
	);

	it.for([
		{
			code: GatewayCloseCodes.InvalidSeq,
			opcode: GatewayOpcodes.Identify,
			url: GATEWAY_SOCKET_URL,
		},
		{
			code: GatewayCloseCodes.SessionTimedOut,
			opcode: GatewayOpcodes.Identify,
			url: GATEWAY_SOCKET_URL,
		},
		{
			code: GatewayCloseCodes.UnknownError,
			opcode: GatewayOpcodes.Resume,
			url: RESUME_SOCKET_URL,
		},
		{ code: 1_001, opcode: GatewayOpcodes.Resume, url: RESUME_SOCKET_URL },
	])(
		'reconnects within a second after close code $code, sending opcode $opcode',
		async ({ code, opcode, url }, { expect }) => {
			const { first, gateway, stub } = await connect();

			await first.close(code);
			await elapse(stub, 1_000);

			const second = await gateway.connection(1);
			await second.received(opcode);
			expect(second.url.href).toBe(url);
		},
	);
});

describe('Gateway backoff', () => {
	it('doubles from a second up to a minute, landing in the upper half', async ({
		expect,
	}) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();

		const ceilings = [1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000];
		await ceilings.reduce(async (previous, ceilingMs, index) => {
			await previous;
			const connection = await gateway.connection(index);
			await connection.close(GatewayCloseCodes.UnknownError);
			await elapse(stub, ceilingMs / 2 - 1);
			expect(gateway.connections).toHaveLength(index + 1);
			await elapse(stub, ceilingMs / 2 + 1);
			await gateway.connection(index + 1);
		}, Promise.resolve());
	});

	it('starts over once a connection is `READY`', async ({ expect }) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();
		await (await gateway.connection(0)).close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 1_000);
		await (await gateway.connection(1)).close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 2_000);
		const third = await gateway.connection(2);
		await third.send(HELLO);
		await expect
			.poll(async () => stub.health())
			.toMatchObject({ sessionId: SESSION_ID });

		await third.close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 1_000);

		await expect.poll(() => gateway.connections).toHaveLength(4);
	});

	it('starts over once a connection is `RESUMED`', async ({ expect }) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();
		const first = await gateway.connection(0);
		await first.send(HELLO);
		await expect
			.poll(async () => stub.health())
			.toMatchObject({ sessionId: SESSION_ID });
		await first.close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 1_000);
		await (await gateway.connection(1)).close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 2_000);
		const third = await gateway.connection(2);
		await third.send(HELLO);
		await third.received(GatewayOpcodes.Resume);
		await stub.health();

		await third.close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 1_000);

		await expect.poll(() => gateway.connections).toHaveLength(4);
	});
});

describe('Gateway stale session', () => {
	it('drops a session that fails to resume three times running, and identifies afresh', async ({
		expect,
	}) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();
		const first = await gateway.connection(0);
		await first.send(HELLO);
		await expect
			.poll(async () => stub.health())
			.toMatchObject({ sessionId: SESSION_ID });

		await first.close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 1_000);
		const second = await gateway.connection(1);
		expect(second.url.href).toBe(RESUME_SOCKET_URL);
		await second.close(GatewayCloseCodes.UnknownError);
		await elapse(stub, 2_000);
		const third = await gateway.connection(2);
		expect(third.url.href).toBe(RESUME_SOCKET_URL);
		await third.close(GatewayCloseCodes.UnknownError);
		await expect.poll(async () => stub.health()).toMatchObject({ sessionId: null });
		await elapse(stub, 4_000);

		const fourth = await gateway.connection(3);
		expect(fourth.url.href).toBe(GATEWAY_SOCKET_URL);
		await fourth.send(HELLO);
		const [identify] = await fourth.received(GatewayOpcodes.Identify);
		expect(identify?.d).toMatchObject({ token: TEST_TOKEN });
	});
});

describe('Gateway connect watchdog', () => {
	it('fails a connect that gets no `HELLO` within 30 seconds', async ({ expect }) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();
		const first = await gateway.connection(0);

		await elapse(stub, CONNECT_TIMEOUT_MS - 1);
		expect(first.closeCode).toBeNull();
		await elapse(stub, 1);

		const closeCode = await first.closed();
		expect(closeCode).toBe(RESUMABLE_CLOSE_CODE);
		await elapse(stub, 1_000);
		await gateway.connection(1);
	});

	it('abandons a connect whose gateway URL lookup outlives the watchdog', async ({
		expect,
	}) => {
		const stub = createHost();
		const gateway = new MockGateway(stub);
		const lookup = Promise.withResolvers<void>();
		server.use(
			http.get(
				'https://discord.com/api/gateway',
				async () => {
					await lookup.promise;
					return HttpResponse.json({ url: GATEWAY_URL });
				},
				{ once: true },
			),
		);
		await stub.start();

		await elapse(stub, CONNECT_TIMEOUT_MS);
		await runInDurableObject(stub, () => {
			lookup.resolve();
		});
		await elapse(stub, 1_000);

		const first = await gateway.connection(0);
		await first.received(GatewayOpcodes.Identify);
		await stub.health();
		expect(gateway.connections).toHaveLength(1);
	});
});

// `evictDurableObject` blocks while durability holds an in-memory timer, which it arms for
// work due within 15 seconds, and which never comes due under the frozen fake clock. The
// first heartbeat lands in that window when its jitter is small, so these tests let it
// fire before they evict.
describe('Gateway eviction', () => {
	it('is woken by its heartbeat alarm and resumes after an eviction while connected', async ({
		expect,
	}) => {
		const { first, gateway, stub } = await connect();
		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat);

		await evictDurableObject(stub);
		vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS);

		const didAlarmRun = await runDurableObjectAlarm(stub);
		expect(didAlarmRun).toBe(true);
		const second = await gateway.connection(1);
		const [resume] = await second.received(GatewayOpcodes.Resume);
		expect(resume?.d).toMatchObject({
			seq: 1,
			session_id: SESSION_ID,
		});
	});

	it('is woken by its watchdog alarm and connects after an eviction mid-connect', async ({
		expect,
	}) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();
		await gateway.connection(0);

		await evictDurableObject(stub);
		vi.advanceTimersByTime(CONNECT_TIMEOUT_MS);

		const didAlarmRun = await runDurableObjectAlarm(stub);
		expect(didAlarmRun).toBe(true);
		const second = await gateway.connection(1);
		await second.send(HELLO);
		await second.received(GatewayOpcodes.Identify);
		expect(gateway.connections).toHaveLength(2);
	});

	it('stays down after an eviction until its pending retry is due', async ({
		expect,
	}) => {
		const { first, gateway, stub } = await connect();
		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat);
		await first.close(GatewayCloseCodes.AuthenticationFailed);
		await expect
			.poll(async () => stub.health())
			.toMatchObject({ status: 'disconnected' });

		await evictDurableObject(stub);
		await stub.start();
		const health = await stub.health();
		expect(health).toMatchObject({
			lastClose: {
				at: Date.now(),
				code: GatewayCloseCodes.AuthenticationFailed,
			},
			status: 'disconnected',
		});
		expect(gateway.connections).toHaveLength(1);
		vi.advanceTimersByTime(ONE_HOUR_MS);

		const didAlarmRun = await runDurableObjectAlarm(stub);
		expect(didAlarmRun).toBe(true);
		const second = await gateway.connection(1);
		await second.received(GatewayOpcodes.Identify);
	});
});

describe('Gateway health', () => {
	it('reports the connection, the session it resumes, and the last close Discord sent', async ({
		expect,
	}) => {
		const stub = createHost();
		const gateway = new MockGateway(stub, { hello: false });
		await stub.start();
		const first = await gateway.connection(0);
		const health = await stub.health();
		expect(health).toEqual({
			connected: false,
			lastClose: null,
			lastSequence: null,
			sessionId: null,
			status: 'connecting',
		});

		await first.send(HELLO);
		await expect
			.poll(async () => stub.health())
			.toEqual({
				connected: true,
				lastClose: null,
				lastSequence: 1,
				sessionId: SESSION_ID,
				status: 'connected',
			});

		await first.send(presenceUpdate(2));
		await first.close(GatewayCloseCodes.UnknownError);
		await expect
			.poll(async () => stub.health())
			.toEqual({
				connected: false,
				lastClose: {
					at: Date.now(),
					code: GatewayCloseCodes.UnknownError,
				},
				lastSequence: 2,
				sessionId: SESSION_ID,
				status: 'disconnected',
			});
	});
});
