import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { describe, it } from 'vite-plus/test';

import { VlrClient } from '#/client.ts';
import EVENT from '#/tests/fixtures/event.html?raw';
import EVENTS from '#/tests/fixtures/events.html?raw';
import MATCH from '#/tests/fixtures/match-completed.html?raw';
import MATCHES from '#/tests/fixtures/matches.html?raw';
import RESULTS from '#/tests/fixtures/results.html?raw';
import { server } from '#/tests/mocks/server.mock.ts';

const client = new VlrClient({
	userAgent: 'test-app/1.0',
});

function servePage(html: string): Array<{ url: string; userAgent: string | null }> {
	const requests: Array<{ url: string; userAgent: string | null }> = [];
	server.use(
		http.get('https://www.vlr.gg/*', ({ request }) => {
			requests.push({
				url: request.url.replace('https://www.vlr.gg', ''),
				userAgent: request.headers.get('User-Agent'),
			});
			return HttpResponse.html(html);
		}),
	);
	return requests;
}

describe('a request', () => {
	it('reads the page of a match, as the user agent of the caller', async ({
		expect,
	}) => {
		const requests = servePage(MATCH);

		const match = await client.getMatch(608_883);
		expect(match).toMatchObject({
			value: {
				id: 608_883,
				status: 'completed',
			},
		});
		expect(requests).toEqual([
			{
				url: '/608883',
				userAgent: 'test-app/1.0',
			},
		]);
	});

	it('reads the page of an event', async ({ expect }) => {
		const requests = servePage(EVENT);

		const event = await client.getEvent(2_787);
		expect(event).toMatchObject({
			value: {
				id: 2_787,
				region: 'br',
			},
		});
		expect(requests).toMatchObject([
			{
				url: '/event/2787',
			},
		]);
	});

	it('lists every event without filters', async ({ expect }) => {
		const requests = servePage(EVENTS);

		const events = await client.listEvents();
		expect(events).toMatchObject({
			value: {
				length: 3,
			},
		});
		expect(requests).toMatchObject([
			{
				url: '/events',
			},
		]);
	});

	it('lists the events of a region and a tier', async ({ expect }) => {
		const requests = servePage(EVENTS);

		await client.listEvents({
			region: 'emea',
			tier: 'vct',
		});
		expect(requests).toMatchObject([
			{
				url: '/events?region=27&tier=60',
			},
		]);
	});

	it('lists matches, and a later page of them', async ({ expect }) => {
		const requests = servePage(MATCHES);

		const matches = await client.listMatches();
		expect(matches).toMatchObject({
			value: {
				length: 3,
			},
		});

		await client.listMatches({
			page: 2,
		});
		expect(requests).toMatchObject([
			{
				url: '/matches',
			},
			{
				url: '/matches?page=2',
			},
		]);
	});

	it('lists results, and a later page of them', async ({ expect }) => {
		const requests = servePage(RESULTS);

		const results = await client.listResults();
		expect(results).toMatchObject({
			value: {
				length: 2,
			},
		});

		await client.listResults({
			page: 2,
		});
		expect(requests).toMatchObject([
			{
				url: '/matches/results',
			},
			{
				url: '/matches/results?page=2',
			},
		]);
	});
});

describe('a request that fails', () => {
	it('is an error with the status of the response', async ({ expect }) => {
		server.use(
			http.get(
				'https://www.vlr.gg/matches',
				() =>
					new HttpResponse(null, {
						status: 503,
					}),
			),
		);

		const matches = await client.listMatches();
		expect(matches).toMatchObject({
			error: {
				_tag: 'HttpError',
				status: 503,
			},
		});
	});

	it('is an error when the page is not the expected one', async ({ expect }) => {
		servePage('<p>Checking your browser</p>');

		const match = await client.getMatch(1);
		expect(match).toMatchObject({
			error: {
				_tag: 'MarkupError',
			},
		});
	});
});

describe.runIf(env.VLR_LIVE)('the real site', () => {
	it('still has the markup that the parsers read', async ({ expect }) => {
		server.disable();

		const [event, events, match, matches] = await Promise.all([
			client.getEvent(2_787),
			client.listEvents({
				tier: 'vct',
			}),
			client.getMatch(608_883),
			client.listMatches(),
		]);
		server.enable();

		expect(event).toMatchObject({
			value: {
				region: 'br',
			},
		});
		expect(events.unwrap().length).toBeGreaterThan(0);
		expect(matches.unwrap().every((item) => item.event.name !== null)).toBe(true);
		expect(match).toMatchObject({
			value: {
				maps: [
					{
						name: 'Breeze',
						players: {
							length: 10,
						},
						rounds: {
							length: 23,
						},
					},
					{
						name: 'Bind',
					},
					{
						name: 'Haven',
					},
				],
				status: 'completed',
				streams: [
					{
						name: 'Gamers Club',
					},
					{},
				],
				team1: {
					score: 2,
					tag: 'MIBR.AC',
				},
				vetoes: {
					length: 7,
				},
			},
		});
	});
});
