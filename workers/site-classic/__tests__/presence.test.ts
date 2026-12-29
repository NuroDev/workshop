import { createTestServer } from '@cloudflare/test-server';
import type { Presence } from '@nurodev/durable-discord-presence/client';
import { describe, it } from 'vite-plus/test';

import { ACTIVE_PRESENCE } from '#/tests/fixtures/presence.fixture.ts';
import { listSources, readPolicy } from '#/tests/helpers/policy.ts';
import { mockPresenceWorkers } from '#/tests/mocks/presence.mock.ts';

const IDLE_TEXT = 'Headphones off';

const OFFLINE_PRESENCE = {
	...ACTIVE_PRESENCE,
	status: {
		code: 'offline',
		message: 'Offline',
	},
} as const satisfies Presence;

async function fetchHomePage(
	answer: string,
): Promise<{ html: string; policy: string; status: number }> {
	await using cleanup = new AsyncDisposableStack();
	const server = createTestServer({
		workers: mockPresenceWorkers(answer),
	});
	cleanup.defer(async () => server.close());
	await server.listen();

	const response = await server.fetch('/');
	const html = await response.text();
	return {
		html,
		policy: readPolicy(response.headers, html),
		status: response.status,
	};
}

describe('the Music widget of the home page', () => {
	it('shows the current presence before any script runs', async ({ expect }) => {
		const { html } = await fetchHomePage(
			`return Response.json(${JSON.stringify(ACTIVE_PRESENCE)});`,
		);

		expect(html).toContain('Digital Love');
		expect(html).toContain('Daft Punk');
		expect(html).toContain('href="https://open.spotify.com/track/track-id"');
		expect(html).not.toContain(IDLE_TEXT);
	});

	it('loads its image from a host that the policy allows', async ({ expect }) => {
		const { html, policy } = await fetchHomePage(
			`return Response.json(${JSON.stringify(ACTIVE_PRESENCE)});`,
		);

		const hosts = [...html.matchAll(/<img [^>]*src="(?<url>https:[^"]+)"/gu)].map(
			(match) => new URL(String(match.groups?.url)).host,
		);
		expect(hosts).toHaveLength(1);
		expect(listSources(policy, 'img-src')).toEqual(expect.arrayContaining(hosts));
	});

	it.for([
		{
			answer: `return Response.json(${JSON.stringify(OFFLINE_PRESENCE)});`,
			state: 'is offline',
		},
		{
			answer: `throw new Error('unavailable');`,
			state: 'cannot be read',
		},
		{
			answer: `return Response.json({ status: 'unknown' });`,
			state: 'is not a presence',
		},
		{
			answer: 'await scheduler.wait(60_000);',
			state: 'takes too long to read',
		},
	])('is idle when the presence $state', async ({ answer }, { expect }) => {
		const { html, status } = await fetchHomePage(answer);

		expect(status).toBe(200);
		expect(html).toContain(IDLE_TEXT);
	});
});
