import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import {
	getLocalEventId,
	type LocalEvent,
	SEEN_EVENTS_KEY,
} from '../../src/lib/local-events';
import { server } from '../mocks/server';

const DISCORD_ENDPOINT = 'https://discord.com/api/v10/channels/:channelId/messages';

const EVENTS: Array<LocalEvent> = [
	{
		date: '2026-08-10',
		description: 'An evening market with local food stalls.',
		location: 'Market Square, Hitchin',
		price: 'Free',
		time: '18:00',
		title: 'Summer evening market',
		url: 'https://example.com/market',
	},
	{
		date: '2026-08-16',
		description: 'An outdoor performance in the park.',
		location: 'Broadway Gardens, Letchworth',
		price: '£8',
		time: '14:00',
		title: 'Theatre in the park',
		url: 'https://example.com/theatre',
	},
];

interface DiscordMessageBody {
	embeds: Array<{ title: string }>;
}

beforeEach(async () => {
	await env.EVENT_STATE.delete(SEEN_EVENTS_KEY);
});

describe('LocalEventsWorkflow', () => {
	it('posts one digest and records each event as seen', async () => {
		const messages: Array<DiscordMessageBody> = [];
		server.use(
			http.post(DISCORD_ENDPOINT, async ({ request }) => {
				messages.push((await request.json()) as DiscordMessageBody);
				return HttpResponse.json({ id: '1' });
			}),
		);

		await using instance = await introspectWorkflowInstance(
			env.LOCAL_EVENTS,
			'events-new',
		);
		await instance.modify(async (modifier) => {
			await modifier.mockStepResult({ name: 'search-local-events' }, EVENTS);
		});
		await env.LOCAL_EVENTS.create({ id: 'events-new' });
		await instance.waitForStatus('complete');

		expect(messages).toHaveLength(1);
		expect(messages[0]?.embeds.map((embed) => embed.title)).toEqual([
			'Summer evening market',
			'Theatre in the park',
		]);
		expect(await env.EVENT_STATE.get(SEEN_EVENTS_KEY, 'json')).toEqual(
			EVENTS.map(getLocalEventId),
		);
	});

	it('does not post events already announced by an earlier run', async () => {
		await env.EVENT_STATE.put(
			SEEN_EVENTS_KEY,
			JSON.stringify(EVENTS.map(getLocalEventId)),
		);
		const messages: Array<DiscordMessageBody> = [];
		server.use(
			http.post(DISCORD_ENDPOINT, async ({ request }) => {
				messages.push((await request.json()) as DiscordMessageBody);
				return HttpResponse.json({ id: '1' });
			}),
		);

		await using instance = await introspectWorkflowInstance(
			env.LOCAL_EVENTS,
			'events-seen',
		);
		await instance.modify(async (modifier) => {
			await modifier.mockStepResult({ name: 'search-local-events' }, EVENTS);
		});
		await env.LOCAL_EVENTS.create({ id: 'events-seen' });
		await instance.waitForStatus('complete');

		expect(messages).toEqual([]);
	});
});
