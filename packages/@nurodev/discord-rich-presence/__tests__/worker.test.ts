import { createExecutionContext, reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, it } from 'vite-plus/test';

import type { DiscordRichPresence } from '#/discord-rich-presence.ts';
import { TRACKED_ID, UNTRACKED_ID, presenceUpdate } from '#/tests/fixtures/discord.ts';
import { expectedPresence } from '#/tests/fixtures/presence.ts';
import { subscribe } from '#/tests/mocks/client.ts';
import { connect } from '#/tests/mocks/presence.ts';
import worker from '#/worker.ts';

/**
 * The instance the Worker forwards every request to. A stub does not outlive `reset()`.
 */
function getStub(): DurableObjectStub<DiscordRichPresence> {
	return env.DISCORD_RICH_PRESENCE.getByName('default');
}

/**
 * Sends a request through the Worker, as the runtime does.
 */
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
			exports: { DiscordRichPresence: {} },
			name: 'does not declare the class as a Durable Object',
		},
	])(
		'fails, naming the fix, in a Worker that $name',
		async ({ exports }, { expect }) => {
			const ctx = createExecutionContext();
			Object.defineProperty(ctx, 'exports', { value: exports });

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
