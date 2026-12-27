import { createExecutionContext, reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, it } from 'vite-plus/test';

import type { DurableDiscordPresence } from '#/durable-discord-presence.ts';
import {
	TRACKED_ID,
	UNTRACKED_ID,
	presenceUpdate,
} from '#/tests/fixtures/discord.fixture.ts';
import { expectedPresence } from '#/tests/fixtures/presence.fixture.ts';
import { subscribe } from '#/tests/mocks/client.mock.ts';
import { connect } from '#/tests/mocks/presence.mock.ts';
import worker from '#/worker.ts';

function getStub(): DurableObjectStub<DurableDiscordPresence> {
	return env.DURABLE_DISCORD_PRESENCE.getByName('default');
}

async function request(url: string, init?: RequestInit): Promise<Response> {
	return worker.fetch(new Request(url, init), env, createExecutionContext());
}

afterEach(async () => {
	await reset();
});

describe('the default Worker', () => {
	it('serves the stored snapshot of a tracked user from any route', async ({
		expect,
	}) => {
		const stub = getStub();
		const { first } = await connect(stub);
		const before = await request(`https://presence.test/presence/${TRACKED_ID}`);
		expect(before.status).toBe(200);

		const bodyBefore = await before.json();
		expect(bodyBefore).toBeNull();

		const client = await subscribe(stub, TRACKED_ID);
		await first.send(presenceUpdate(TRACKED_ID, 2));
		await client.received(1);

		const after = await request(`https://presence.test/${TRACKED_ID}`);
		const bodyAfter = await after.json();
		expect(bodyAfter).toEqual(expectedPresence(TRACKED_ID));
	});

	it('is 404 for an untracked user', async ({ expect }) => {
		await connect(getStub());

		const response = await request(`https://presence.test/presence/${UNTRACKED_ID}`);
		expect(response.status).toBe(404);
	});

	it.for([
		{
			exports: {},
			name: 'does not export the class',
		},
		{
			// The runtime's stand-in for a class that is not a Durable Object has none of the
			// namespace's methods.
			exports: {
				DurableDiscordPresence: {},
			},
			name: 'does not declare the class as a Durable Object',
		},
	])(
		'fails, naming the fix, in a Worker that $name',
		async ({ exports }, { expect }) => {
			const ctx = createExecutionContext();
			Object.defineProperty(ctx, 'exports', {
				value: exports,
			});

			const response = worker.fetch(
				new Request(`https://presence.test/presence/${TRACKED_ID}`),
				env,
				ctx,
			);

			await expect(response).rejects.toThrow(
				'Export the class under that name, and declare it with `exports.durableObject({ storage: "sqlite" })`',
			);
		},
	);

	it('reports the health of the gateway from any route, without the session ID', async ({
		expect,
	}) => {
		await connect(getStub());

		await expect
			.poll(async () => {
				const response = await request('https://presence.test/presence/health');
				return response.json();
			})
			.toEqual({
				connected: true,
				lastClose: null,
				lastSequence: 1,
				retryAt: null,
				status: 'connected',
			});
	});

	it('reports the health of a gateway that is off, without the session ID', async ({
		expect,
	}) => {
		const ctx = createExecutionContext();
		Object.defineProperty(ctx, 'exports', {
			value: {
				DurableDiscordPresence: env.GATEWAY_OFF_PRESENCE,
			},
		});

		const response = await worker.fetch(
			new Request('https://presence.test/health'),
			env,
			ctx,
		);
		expect(response.status).toBe(200);

		const body = await response.json();
		expect(body).toEqual({
			connected: false,
			lastClose: null,
			lastSequence: null,
			retryAt: null,
			status: 'disconnected',
		});
	});

	it('forwards a request to `/health` that is not a `GET` to the object', async ({
		expect,
	}) => {
		await connect(getStub());

		const response = await request('https://presence.test/presence/health', {
			method: 'POST',
		});
		expect(response.status).toBe(404);
	});

	it('subscribes a WebSocket to the updates of a tracked user', async ({ expect }) => {
		const { first } = await connect(getStub());
		const client = await subscribe(
			{
				fetch: async (url, init) => request(url, init),
			},
			TRACKED_ID,
		);

		await first.send(presenceUpdate(TRACKED_ID, 2));

		const presences = await client.received(1);
		expect(presences).toEqual([expectedPresence(TRACKED_ID)]);
	});
});
