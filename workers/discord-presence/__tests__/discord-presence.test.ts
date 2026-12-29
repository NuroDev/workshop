import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

import type config from '#/cloudflare.config.ts';

const server = createTestServer({
	workers: [
		{
			envOverrides: {
				DISCORD_BOT_TOKEN: bindings.text('placeholder-token'),
				// The tests never reach Discord.
				DISCORD_GATEWAY_ENABLED: bindings.text('false'),
			},
			projectDir: new URL('../', import.meta.url),
		},
	],
});

const worker = server.getWorker<{ default: typeof config }>();

beforeAll(async () => {
	await server.listen();
});

afterAll(async () => {
	await server.close();
});

describe('the discord-presence Worker', () => {
	it('reports a gateway that is off', async ({ expect }) => {
		const response = await server.fetch('/health');
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			connected: false,
			lastClose: null,
			lastSequence: null,
			retryAt: null,
			status: 'disconnected',
		});
	});

	it('serves no presence for the tracked user before the first update', async ({
		expect,
	}) => {
		const { DISCORD_USER_IDS: userId } = await worker.getEnv();

		const response = await server.fetch(`/${userId}`);
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toBeNull();
	});

	it('answers an untracked user with a 404', async ({ expect }) => {
		const response = await server.fetch('/1');
		expect(response.status).toBe(404);
	});

	it('answers a method other than `GET` with a 405', async ({ expect }) => {
		const { DISCORD_USER_IDS: userId } = await worker.getEnv();

		const response = await server.fetch(`/${userId}`, {
			method: 'POST',
		});
		expect(response.status).toBe(405);
	});
});
