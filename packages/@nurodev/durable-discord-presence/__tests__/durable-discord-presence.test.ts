import { Panic, Result } from 'better-result';
import {
	evictDurableObject,
	reset,
	runDurableObjectAlarm,
	runInDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import {
	ActivityType,
	GatewayCloseCodes,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, it, vi } from 'vite-plus/test';

import { DurableDiscordPresence } from '#/durable-discord-presence.ts';
import {
	OTHER_TRACKED_ID,
	TRACKED_ID,
	UNTRACKED_ID,
	guildCreate,
	memberData,
	memberUpdate,
	presenceUpdate,
	presenceUpdateData,
	spotifyActivity,
} from '#/tests/fixtures/discord.fixture.ts';
import {
	expectedOfflinePresence,
	expectedPresence,
	expectedUser,
} from '#/tests/fixtures/presence.fixture.ts';
import {
	FATAL_RETRY_DELAY_MS,
	elapse,
	fakeDateInEachTest,
} from '#/tests/helpers/clock.ts';
import { createStub, failStorageCall } from '#/tests/helpers/durable-object.ts';
import { takeUnhandledRejection } from '#/tests/helpers/unhandled-rejection.ts';
import { subscribe } from '#/tests/mocks/client.mock.ts';
import {
	HEARTBEAT_INTERVAL_MS,
	MockGateway,
	SESSION_ID,
} from '#/tests/mocks/gateway.mock.ts';
import { connect } from '#/tests/mocks/presence.mock.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import { HOOK_REJECTION_MESSAGE } from '#/tests/worker.ts';

async function request(
	stub: DurableObjectStub<DurableDiscordPresence>,
	path: string,
	init?: RequestInit,
): Promise<Response> {
	return stub.fetch(`https://presence.test${path}`, init);
}

async function countConnections(
	stub: DurableObjectStub<DurableDiscordPresence>,
): Promise<number> {
	return runInDurableObject(stub, (_, ctx) => ctx.getWebSockets().length);
}

function getConstructionPanic(ctx: DurableObjectState, variables: object): Panic | null {
	return Result.try(() => new DurableDiscordPresence<object>(ctx, variables)).match({
		err: (error) => (Panic.is(error.cause) ? error.cause : null),
		ok: () => null,
	});
}

fakeDateInEachTest();

afterEach(async () => {
	await reset();
});

describe('DurableDiscordPresence updates', () => {
	it('pushes an update only to the clients subscribed to its user', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const tracked = await subscribe(stub, TRACKED_ID);
		const other = await subscribe(stub, OTHER_TRACKED_ID);

		await first.send(guildCreate(2));
		await first.send(presenceUpdate(TRACKED_ID, 3));
		const trackedPresences = await tracked.received(1);
		expect(trackedPresences).toEqual([expectedPresence(TRACKED_ID)]);

		await first.send(
			presenceUpdate(OTHER_TRACKED_ID, 4, {
				status: 'idle',
			}),
		);
		const otherPresences = await other.received(1);
		expect(otherPresences).toEqual([expectedPresence(OTHER_TRACKED_ID, 'idle')]);
		expect(tracked.presences).toEqual([expectedPresence(TRACKED_ID)]);
	});

	it('lets a client go, and keeps pushing to the rest', async ({ expect }) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const leaving = await subscribe(stub, TRACKED_ID);
		const staying = await subscribe(stub, TRACKED_ID);

		leaving.close();
		await expect.poll(async () => countConnections(stub)).toBe(1);
		await first.send(presenceUpdate(TRACKED_ID, 2));

		const stayingPresences = await staying.received(1);
		expect(stayingPresences).toEqual([expectedPresence(TRACKED_ID)]);
		expect(leaving.presences).toEqual([]);
	});

	it('answers `get` with `null` before the first update, then with the stored snapshot', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const early = await subscribe(stub, TRACKED_ID);
		const earlyPresence = await early.get();
		expect(earlyPresence).toBeNull();

		await first.send(presenceUpdate(TRACKED_ID, 2));
		await early.received(1);
		const late = await subscribe(stub, TRACKED_ID);

		const latePresence = await late.get();
		expect(latePresence).toEqual(expectedPresence(TRACKED_ID));
	});

	it('attaches the profile from the last member update to the next presence', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		await first.send(memberUpdate(TRACKED_ID, 2));
		await first.send(presenceUpdate(TRACKED_ID, 3));

		const [presence] = await client.received(1);
		expect(presence?.user).toEqual({
			avatar: {
				height: 128,
				mimeType: 'image/webp',
				url: `https://cdn.discordapp.com/avatars/${TRACKED_ID}/abc.webp`,
				width: 128,
			},
			id: TRACKED_ID,
			name: 'nuro',
			username: 'nuro',
		});
	});

	it('hands each pushed presence to `onPresenceUpdate`', async ({ expect }) => {
		const stub = createStub(env.HOOKED_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		await first.send(presenceUpdate(TRACKED_ID, 2));

		const pushed = await client.received(1);
		const updates = await stub.updates();
		expect(updates).toEqual(pushed);
	});

	it('keeps the update a rejecting `onPresenceUpdate` was handed, and handles the next', async ({
		expect,
	}) => {
		const stub = createStub(env.REJECTING_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		const rejection = takeUnhandledRejection();

		await first.send(presenceUpdate(TRACKED_ID, 2));

		const reason = await rejection;
		expect(reason).toBe(String(new Error(HOOK_REJECTION_MESSAGE)));

		const pushed = await client.received(1);
		expect(pushed).toEqual([expectedPresence(TRACKED_ID)]);

		const stored = await stub.getPresence(TRACKED_ID);
		expect(stored).toEqual(expectedPresence(TRACKED_ID));

		await first.send(
			presenceUpdate(TRACKED_ID, 3, {
				status: 'idle',
			}),
		);

		const expected = [
			expectedPresence(TRACKED_ID),
			expectedPresence(TRACKED_ID, 'idle'),
		];
		const received = await client.received(2);
		expect(received).toEqual(expected);

		const updates = await stub.updates();
		expect(updates).toEqual(expected);

		const storedNext = await stub.getPresence(TRACKED_ID);
		expect(storedNext).toEqual(expected[1]);

		const health = await stub.getHealth();
		expect(health).toMatchObject({
			connected: true,
			lastSequence: 3,
			status: 'connected',
		});
	});

	it('discards an update that a newer one overtook while it awaited its artwork', async ({
		expect,
	}) => {
		const stub = createStub(env.HOOKED_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		const artwork = Promise.withResolvers<void>();
		server.use(
			http.get('https://i.scdn.co/image/slow', async () => {
				await artwork.promise;
				return HttpResponse.error();
			}),
		);

		await first.send(
			presenceUpdate(TRACKED_ID, 2, {
				activities: [spotifyActivity('slow')],
			}),
		);
		await first.send(
			presenceUpdate(TRACKED_ID, 3, {
				status: 'idle',
			}),
		);
		await client.received(1);
		await runInDurableObject(stub, () => {
			artwork.resolve();
		});
		await first.send(
			presenceUpdate(TRACKED_ID, 4, {
				status: 'dnd',
			}),
		);

		const expected = [
			expectedPresence(TRACKED_ID, 'idle'),
			expectedPresence(TRACKED_ID, 'dnd'),
		];

		const received = await client.received(2);
		expect(received).toEqual(expected);

		const updates = await stub.updates();
		expect(updates).toEqual(expected);

		const storedPresence = await stub.getPresence(TRACKED_ID);
		expect(storedPresence).toEqual(expected[1]);
	});
});

describe('DurableDiscordPresence guilds', () => {
	it('stores, pushes, and hands on a tracked presence from the guild, with the profile from its members', async ({
		expect,
	}) => {
		const stub = createStub(env.HOOKED_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		await first.send(
			guildCreate(2, {
				members: [memberData(TRACKED_ID)],
				presences: [
					presenceUpdateData(TRACKED_ID, {
						status: 'idle',
					}),
				],
			}),
		);

		const expected = {
			...expectedPresence(TRACKED_ID, 'idle'),
			user: expectedUser(TRACKED_ID),
		};

		const received = await client.received(1);
		expect(received).toEqual([expected]);

		const updates = await stub.updates();
		expect(updates).toEqual([expected]);

		const stored = await stub.getPresence(TRACKED_ID);
		expect(stored).toEqual(expected);
	});

	it('marks a tracked member the guild reports no presence for as offline', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		await first.send(presenceUpdate(TRACKED_ID, 2));
		await client.received(1);

		await first.send(
			guildCreate(3, {
				members: [memberData(TRACKED_ID)],
			}),
		);

		const received = await client.received(2);
		expect(received).toEqual([
			expectedPresence(TRACKED_ID),
			expectedOfflinePresence(TRACKED_ID),
		]);

		const stored = await stub.getPresence(TRACKED_ID);
		expect(stored).toEqual(expectedOfflinePresence(TRACKED_ID));
	});

	it('keeps the stored presence of a tracked user the guild does not report', async ({
		expect,
	}) => {
		const stub = createStub(env.HOOKED_PRESENCE);
		const { first } = await connect(stub);
		const tracked = await subscribe(stub, TRACKED_ID);
		const other = await subscribe(stub, OTHER_TRACKED_ID);
		await first.send(presenceUpdate(TRACKED_ID, 2));
		await tracked.received(1);

		await first.send(
			guildCreate(3, {
				members: [memberData(OTHER_TRACKED_ID)],
				presences: [presenceUpdateData(OTHER_TRACKED_ID)],
			}),
		);
		await other.received(1);

		const updates = await stub.updates();
		expect(updates).toEqual([
			expectedPresence(TRACKED_ID),
			{
				...expectedPresence(OTHER_TRACKED_ID),
				user: expectedUser(OTHER_TRACKED_ID),
			},
		]);

		const stored = await stub.getPresence(TRACKED_ID);
		expect(stored).toEqual(expectedPresence(TRACKED_ID));
	});

	it('stores and serves no untracked member or presence', async ({ expect }) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		await first.send(
			guildCreate(2, {
				members: [memberData(UNTRACKED_ID), memberData(TRACKED_ID)],
				presences: [
					presenceUpdateData(UNTRACKED_ID),
					presenceUpdateData(TRACKED_ID),
				],
			}),
		);
		await client.received(1);

		const untrackedPresence = await stub.getPresence(UNTRACKED_ID);
		expect(untrackedPresence).toBeNull();

		const stored = await runInDurableObject(stub, (_, ctx) =>
			JSON.stringify([...ctx.storage.kv.list()]),
		);
		expect(stored).not.toContain(`"id":"${UNTRACKED_ID}"`);
	});

	it('changes nothing for an unavailable guild, and handles the next dispatch', async ({
		expect,
	}) => {
		const stub = createStub(env.HOOKED_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		await first.send(presenceUpdate(TRACKED_ID, 2));
		await client.received(1);

		await first.send({
			d: {
				id: '10',
				unavailable: true,
			},
			op: GatewayOpcodes.Dispatch,
			s: 3,
			t: GatewayDispatchEvents.GuildCreate,
		});
		await first.send(
			presenceUpdate(TRACKED_ID, 4, {
				status: 'idle',
			}),
		);

		const expected = [
			expectedPresence(TRACKED_ID),
			expectedPresence(TRACKED_ID, 'idle'),
		];
		const received = await client.received(2);
		expect(received).toEqual(expected);

		const updates = await stub.updates();
		expect(updates).toEqual(expected);
	});

	it('seeds a tracked user in a guild whose untracked entries it cannot read', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		await first.send(
			guildCreate(2, {
				members: [
					{
						user: {
							id: UNTRACKED_ID,
						},
					},
					{
						nick: 'no user',
					},
					{
						user: {
							username: 'no ID',
						},
					},
					memberData(TRACKED_ID),
				],
				presences: [
					{
						status: 'invisible',
						user: {
							id: UNTRACKED_ID,
						},
					},
					{
						status: 'online',
					},
					{
						status: 'online',
						user: {
							id: 9,
						},
					},
					presenceUpdateData(TRACKED_ID),
				],
			}),
		);

		const received = await client.received(1);
		expect(received).toEqual([
			{
				...expectedPresence(TRACKED_ID),
				user: expectedUser(TRACKED_ID),
			},
		]);
	});

	it('skips a tracked entry it cannot parse, and seeds the rest', async ({
		expect,
	}) => {
		const stub = createStub(env.HOOKED_PRESENCE);
		const { first } = await connect(stub);
		const tracked = await subscribe(stub, TRACKED_ID);
		const other = await subscribe(stub, OTHER_TRACKED_ID);

		await first.send(
			guildCreate(2, {
				members: [
					{
						user: {
							id: TRACKED_ID,
						},
					},
					memberData(OTHER_TRACKED_ID),
				],
				presences: [
					{
						...presenceUpdateData(TRACKED_ID),
						status: 'invisible',
					},
					presenceUpdateData(OTHER_TRACKED_ID),
				],
			}),
		);

		const otherExpected = {
			...expectedPresence(OTHER_TRACKED_ID),
			user: expectedUser(OTHER_TRACKED_ID),
		};
		const otherReceived = await other.received(1);
		expect(otherReceived).toEqual([otherExpected]);

		const updates = await stub.updates();
		expect(updates).toEqual([otherExpected]);

		await first.send(presenceUpdate(TRACKED_ID, 3));

		const trackedReceived = await tracked.received(1);
		expect(trackedReceived).toEqual([expectedPresence(TRACKED_ID)]);
	});

	it('lets a presence update that overtakes a seeded presence mid-transform win', async ({
		expect,
	}) => {
		const stub = createStub(env.HOOKED_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		const artwork = Promise.withResolvers<void>();
		server.use(
			http.get('https://i.scdn.co/image/slow', async () => {
				await artwork.promise;
				return HttpResponse.error();
			}),
		);

		await first.send(
			guildCreate(2, {
				presences: [
					presenceUpdateData(TRACKED_ID, {
						activities: [spotifyActivity('slow')],
					}),
				],
			}),
		);
		await first.send(
			presenceUpdate(TRACKED_ID, 3, {
				status: 'idle',
			}),
		);
		await client.received(1);
		await runInDurableObject(stub, () => {
			artwork.resolve();
		});
		await first.send(
			presenceUpdate(TRACKED_ID, 4, {
				status: 'dnd',
			}),
		);

		const expected = [
			expectedPresence(TRACKED_ID, 'idle'),
			expectedPresence(TRACKED_ID, 'dnd'),
		];

		const received = await client.received(2);
		expect(received).toEqual(expected);

		const updates = await stub.updates();
		expect(updates).toEqual(expected);
	});

	it('lets a presence update win over a seed from the same guild as a slower one', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const tracked = await subscribe(stub, TRACKED_ID);
		const other = await subscribe(stub, OTHER_TRACKED_ID);
		const artwork = Promise.withResolvers<void>();
		server.use(
			http.get('https://i.scdn.co/image/slow', async () => {
				await artwork.promise;
				return HttpResponse.error();
			}),
		);

		await first.send(
			guildCreate(2, {
				presences: [
					presenceUpdateData(TRACKED_ID, {
						activities: [spotifyActivity('slow')],
					}),
					presenceUpdateData(OTHER_TRACKED_ID),
				],
			}),
		);
		await first.send(
			presenceUpdate(OTHER_TRACKED_ID, 3, {
				status: 'idle',
			}),
		);
		await runInDurableObject(stub, () => {
			artwork.resolve();
		});
		await tracked.received(1);

		const expected = [
			expectedPresence(OTHER_TRACKED_ID),
			expectedPresence(OTHER_TRACKED_ID, 'idle'),
		];
		const received = await other.received(2);
		expect(received).toEqual(expected);

		const stored = await stub.getPresence(OTHER_TRACKED_ID);
		expect(stored).toEqual(expected[1]);
	});
});

describe('DurableDiscordPresence activities', () => {
	it.for([
		{
			name: 'a custom status with a unicode emoji',
			sent: {
				created_at: 1,
				emoji: {
					name: '🔥',
				},
				id: 'custom',
				name: 'Custom Status',
				state: 'Cooking',
				type: ActivityType.Custom,
			},
			stored: [],
		},
		{
			name: 'a Listening activity that is not Spotify',
			sent: {
				application_id: '773825528921849856',
				created_at: 1,
				details: 'Song',
				id: 'b7a4e1c2d3f40516',
				name: 'Apple Music',
				state: 'Artist',
				timestamps: {
					start: 1_000,
				},
				type: ActivityType.Listening,
			},
			stored: [
				{
					application_id: '773825528921849856',
					assets: {},
					created_at: 1,
					details: 'Song',
					id: 'b7a4e1c2d3f40516',
					name: 'Apple Music',
					state: 'Artist',
					timestamps: {
						start: 1_000,
					},
					type: ActivityType.Listening,
				},
			],
		},
		{
			name: 'an activity with no timestamps',
			sent: {
				created_at: 1,
				id: 'game',
				name: 'Game',
				type: ActivityType.Playing,
			},
			stored: [
				{
					assets: {},
					created_at: 1,
					id: 'game',
					name: 'Game',
					timestamps: {},
					type: ActivityType.Playing,
				},
			],
		},
	])('stores and pushes an update with $name', async ({ sent, stored }, { expect }) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		await first.send(
			presenceUpdate(TRACKED_ID, 2, {
				activities: [sent],
				status: 'idle',
			}),
		);

		const expected = {
			...expectedPresence(TRACKED_ID, 'idle'),
			activities: stored,
		};
		await expect.poll(async () => stub.getPresence(TRACKED_ID)).toEqual(expected);

		const received = await client.received(1);
		expect(received).toEqual([expected]);
	});

	it('skips an activity of no known shape, and keeps the rest of the update', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		server.use(http.get('https://i.scdn.co/image/*', () => HttpResponse.error()));

		await first.send(
			presenceUpdate(TRACKED_ID, 2, {
				activities: [
					{
						id: 'mystery',
						type: 99,
					},
					spotifyActivity('track'),
				],
				status: 'dnd',
			}),
		);

		const expected = {
			...expectedPresence(TRACKED_ID, 'dnd'),
			spotify: {
				album: 'Album',
				artist: 'Artist',
				artwork: {
					height: 640,
					mimeType: 'image/jpeg',
					url: 'https://i.scdn.co/image/track',
					width: 640,
				},
				song: 'Song',
				timestamps: {
					end: new Date(2_000).toISOString(),
					start: new Date(1_000).toISOString(),
				},
				trackId: 'track',
			},
		};
		await expect.poll(async () => stub.getPresence(TRACKED_ID)).toEqual(expected);

		const received = await client.received(1);
		expect(received).toEqual([expected]);
	});
});

describe('DurableDiscordPresence allowlist', () => {
	it('drops the dispatches of an untracked user before any write or request', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		const requested: Array<string> = [];
		server.use(
			http.get('https://i.scdn.co/image/*', ({ request: artwork }) => {
				requested.push(new URL(artwork.url).pathname);
				return HttpResponse.error();
			}),
		);

		await first.send(memberUpdate(UNTRACKED_ID, 2));
		await first.send(
			presenceUpdate(UNTRACKED_ID, 3, {
				activities: [spotifyActivity('untracked')],
			}),
		);
		await first.send(
			presenceUpdate(TRACKED_ID, 4, {
				activities: [spotifyActivity('tracked')],
			}),
		);
		await client.received(1);

		expect(requested).toEqual(['/image/tracked']);

		const untrackedPresence = await stub.getPresence(UNTRACKED_ID);
		expect(untrackedPresence).toBeNull();

		const stored = await runInDurableObject(stub, (_, ctx) =>
			JSON.stringify([...ctx.storage.kv.list()]),
		);
		expect(stored).not.toContain(`"id":"${UNTRACKED_ID}"`);
	});

	it('treats an untracked user as unknown over HTTP and WebSockets', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		await connect(stub);

		const read = await request(stub, `/presence/${UNTRACKED_ID}`);
		const upgrade = await request(stub, `/presence/${UNTRACKED_ID}`, {
			headers: {
				Upgrade: 'websocket',
			},
		});
		const root = await request(stub, '/');

		expect(read.status).toBe(404);
		expect(upgrade.status).toBe(404);
		expect(upgrade.webSocket).toBeNull();
		expect(root.status).toBe(404);
	});
});

describe('DurableDiscordPresence over HTTP', () => {
	it('returns `null`, then the stored snapshot, as JSON at any route ending in the user ID', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		const before = await request(stub, `/presence/${TRACKED_ID}`);
		expect(before.status).toBe(200);
		expect(before.headers.get('Content-Type')).toContain('application/json');

		const bodyBefore = await before.json();
		expect(bodyBefore).toBeNull();

		await first.send(presenceUpdate(TRACKED_ID, 2));
		await client.received(1);

		const after = await request(stub, `/${TRACKED_ID}`);
		const bodyAfter = await after.json();
		expect(bodyAfter).toEqual(expectedPresence(TRACKED_ID));
	});

	it('is 405 for a tracked user with a method other than `GET`', async ({ expect }) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		await connect(stub);

		const response = await request(stub, `/presence/${TRACKED_ID}`, {
			method: 'POST',
		});

		expect(response.status).toBe(405);
		expect(response.headers.get('Allow')).toBe('GET');
	});
});

describe('DurableDiscordPresence getPresence', () => {
	it('reads a stored presence or profile that is no longer valid as absent', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);
		await first.send(memberUpdate(TRACKED_ID, 2));
		await first.send(presenceUpdate(TRACKED_ID, 3));
		await client.received(1);

		await runInDurableObject(stub, (_, ctx) => {
			const entries = [...ctx.storage.kv.list()];
			for (const [key] of entries) {
				ctx.storage.kv.put(key, {
					corrupt: true,
				});
			}
		});

		const storedPresence = await stub.getPresence(TRACKED_ID);
		expect(storedPresence).toBeNull();

		const response = await request(stub, `/presence/${TRACKED_ID}`);
		const body = await response.json();
		expect(body).toBeNull();

		await first.send(
			presenceUpdate(TRACKED_ID, 4, {
				status: 'idle',
			}),
		);
		const [, next] = await client.received(2);
		expect(next).toEqual(expectedPresence(TRACKED_ID, 'idle'));
	});

	it('throws, rather than report no presence, when the storage fails', async ({
		expect,
	}) => {
		const stub = createStub(env.GATEWAY_OFF_PRESENCE);

		await runInDurableObject(stub, (_, { storage }) => {
			vi.spyOn(storage.kv, 'get').mockImplementation(failStorageCall);
		});
		const read = runInDurableObject(stub, (instance) =>
			instance.getPresence(TRACKED_ID),
		);

		await expect(read).rejects.toThrow('failed');
	});
});

describe('DurableDiscordPresence configuration', () => {
	it('reads its token and users from `DISCORD_BOT_TOKEN` and `DISCORD_USER_IDS`', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);

		const [identify] = await first.received(GatewayOpcodes.Identify);
		expect(identify?.d).toMatchObject({
			token: env.DISCORD_BOT_TOKEN,
		});

		const trackedResponse = await request(stub, `/presence/${OTHER_TRACKED_ID}`);
		expect(trackedResponse.status).toBe(200);

		const untrackedResponse = await request(stub, '/presence/3');
		expect(untrackedResponse.status).toBe(404);
	});

	it('takes its options from an overriding `configure`', async ({ expect }) => {
		const stub = createStub(env.RENAMED_TOKEN_PRESENCE);
		const { first } = await connect(stub);

		const [identify] = await first.received(GatewayOpcodes.Identify);
		expect(identify?.d).toMatchObject({
			token: env.PRESENCE_BOT_TOKEN,
		});

		const configuredResponse = await request(
			stub,
			`/presence/${env.PRESENCE_USER_ID}`,
		);
		expect(configuredResponse.status).toBe(200);

		const unconfiguredResponse = await request(stub, `/presence/${TRACKED_ID}`);
		expect(unconfiguredResponse.status).toBe(404);
	});

	it.for([
		{
			name: 'no token',
			variable: 'DISCORD_BOT_TOKEN',
			variables: {
				DISCORD_USER_IDS: '1',
			},
		},
		{
			name: 'an empty token',
			variable: 'DISCORD_BOT_TOKEN',
			variables: {
				DISCORD_BOT_TOKEN: '',
				DISCORD_USER_IDS: '1',
			},
		},
		{
			name: 'no user IDs',
			variable: 'DISCORD_USER_IDS',
			variables: {
				DISCORD_BOT_TOKEN: 'token',
			},
		},
		{
			name: 'a list of no user IDs',
			variable: 'DISCORD_USER_IDS',
			variables: {
				DISCORD_BOT_TOKEN: 'token',
				DISCORD_USER_IDS: ' , ',
			},
		},
		{
			name: 'a gateway switch other than `true` or `false`',
			variable: 'DISCORD_GATEWAY_ENABLED',
			variables: {
				DISCORD_BOT_TOKEN: 'token',
				DISCORD_GATEWAY_ENABLED: 'no',
				DISCORD_USER_IDS: '1',
			},
		},
	])(
		'fails to construct with $name, naming $variable',
		async ({ variable, variables }, { expect }) => {
			const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
			await connect(stub);

			const panic = await runInDurableObject(stub, (_, ctx) =>
				getConstructionPanic(ctx, variables),
			);
			expect(panic?.message).toContain(variable);
		},
	);

	it('opens no gateway session when `DISCORD_GATEWAY_ENABLED` is `false`', async ({
		expect,
	}) => {
		const stub = createStub(env.GATEWAY_OFF_PRESENCE);
		const gateway = new MockGateway(stub);

		const response = await request(stub, `/presence/${TRACKED_ID}`);
		expect(response.status).toBe(200);

		const body = await response.json();
		expect(body).toBeNull();

		const health = await stub.getHealth();
		expect(health).toEqual({
			connected: false,
			lastClose: null,
			lastSequence: null,
			retryAt: null,
			sessionId: null,
			status: 'disconnected',
		});

		const didAlarmRun = await runDurableObjectAlarm(stub);
		expect(didAlarmRun).toBe(false);
		expect(gateway.connections).toEqual([]);
	});

	it('serves stored snapshots without a gateway session once the gateway is off', async ({
		expect,
	}) => {
		const stub = createStub(env.SWITCHABLE_PRESENCE);
		const { first, gateway } = await connect(stub);
		const client = await subscribe(stub, TRACKED_ID);

		await first.send(presenceUpdate(TRACKED_ID, 2));
		const [stored] = await client.received(1);

		// The first heartbeat may be due within durability's in-memory timer window, which
		// blocks an eviction, so it fires first.
		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat);
		await first.close(GatewayCloseCodes.AuthenticationFailed);
		await expect
			.poll(async () => stub.getHealth())
			.toMatchObject({
				status: 'disconnected',
			});

		await stub.turnGatewayOff();
		await evictDurableObject(stub);
		vi.advanceTimersByTime(FATAL_RETRY_DELAY_MS);

		const healthBeforeAlarm = await stub.getHealth();
		expect(healthBeforeAlarm).toEqual({
			connected: false,
			lastClose: null,
			lastSequence: null,
			retryAt: null,
			sessionId: null,
			status: 'disconnected',
		});

		const didAlarmRun = await runDurableObjectAlarm(stub);
		expect(didAlarmRun).toBe(true);

		const healthAfterAlarm = await stub.getHealth();
		expect(healthAfterAlarm).toMatchObject({
			status: 'disconnected',
		});
		expect(gateway.connections).toHaveLength(1);

		const presence = await stub.getPresence(TRACKED_ID);
		expect(presence).toEqual(stored);

		const response = await request(stub, `/presence/${TRACKED_ID}`);
		const body = await response.json();
		expect(body).toEqual(stored);
	});
});

describe('DurableDiscordPresence health', () => {
	it('reports the gateway connection, with the last close Discord sent', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first } = await connect(stub);
		await expect
			.poll(async () => stub.getHealth())
			.toMatchObject({
				connected: true,
				lastClose: null,
				sessionId: SESSION_ID,
			});

		await first.close(GatewayCloseCodes.AuthenticationFailed);

		await expect
			.poll(async () => stub.getHealth())
			.toMatchObject({
				lastClose: {
					at: Date.now(),
					code: GatewayCloseCodes.AuthenticationFailed,
				},
				status: 'disconnected',
			});
	});
});

describe('DurableDiscordPresence reconnect', () => {
	it('connects the gateway at once after Discord rejects the token', async ({
		expect,
	}) => {
		const stub = createStub(env.DURABLE_DISCORD_PRESENCE);
		const { first, gateway } = await connect(stub);
		await first.close(GatewayCloseCodes.AuthenticationFailed);
		await expect
			.poll(async () => stub.getHealth())
			.toMatchObject({
				status: 'disconnected',
			});

		await stub.reconnect();

		const second = await gateway.connection(1);
		const [identify] = await second.received(GatewayOpcodes.Identify);
		expect(identify?.d).toMatchObject({
			token: env.DISCORD_BOT_TOKEN,
		});
		await expect
			.poll(async () => stub.getHealth())
			.toMatchObject({
				connected: true,
				sessionId: SESSION_ID,
			});
	});

	it('does nothing once the gateway is off', async ({ expect }) => {
		const stub = createStub(env.SWITCHABLE_PRESENCE);
		const { first, gateway } = await connect(stub);
		// The first heartbeat may be due within durability's in-memory timer window, which
		// blocks an eviction, so it fires first.
		await elapse(stub, HEARTBEAT_INTERVAL_MS);
		await first.received(GatewayOpcodes.Heartbeat);
		await stub.turnGatewayOff();
		await evictDurableObject(stub);

		await stub.reconnect();

		const health = await stub.getHealth();
		expect(health).toMatchObject({
			status: 'disconnected',
		});
		expect(gateway.connections).toHaveLength(1);
	});
});
