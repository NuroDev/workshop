import { describe, expect, test } from 'bun:test';
import { testClient } from 'hono/testing';

import { app } from '../src/index';

const client = testClient(app);

describe('API Worker', () => {
	describe('GET /health', () => {
		test('should return 200 when VLR.gg is reachable', async () => {
			const res = await client.health.$get();
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toMatchSnapshot();
		});
	});

	describe('GET /events/completed', () => {
		test('should return completed events without page param', async () => {
			const res = await client.events.completed.$get({
				query: {},
			});
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});

		test('should return completed events with valid page param', async () => {
			const res = await client.events.completed.$get({ query: { page: '2' } });
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});
	});

	describe('GET /events/upcoming', () => {
		test('should return upcoming events', async () => {
			const res = await client.events.upcoming.$get();
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});
	});

	describe('GET /matches/live_score', () => {
		test('should return live matches', async () => {
			const res = await client.matches.live_score.$get();
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});
	});

	describe('GET /matches/results', () => {
		test('should return match results', async () => {
			const res = await client.matches.results.$get();
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});
	});

	describe('GET /matches/upcoming', () => {
		test('should return upcoming matches', async () => {
			const res = await client.matches.upcoming.$get();
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});
	});

	describe('GET /news', () => {
		test('should return news articles', async () => {
			const res = await client.news.$get();
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});
	});

	describe('GET /rankings/:region', () => {
		test('should return rankings for valid region', async () => {
			const res = await client.rankings[':region'].$get({
				param: { region: 'na' },
			});
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});

		test('should return 404 for invalid region', async () => {
			const res = await client.rankings[':region'].$get({
				param: {
					// @ts-expect-error Intentional invalid param
					region: 'invalid',
				},
			});

			// Note: Invalid regions are handled by the default hook, so typed status codes aren't correct.
			expect(res.status).toBe(404 as 200);
		});
	});

	describe('GET /stats/:region', () => {
		test('should return stats for valid region and timespan', async () => {
			const res = await client.stats[':region'].$get({
				param: { region: 'na' },
				query: { timespan: '30d' },
			});
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toHaveProperty('data');
			expect(body).toHaveProperty('error', null);
			expect(Array.isArray(body.data)).toBe(true);
		});

		test('should return 404 for invalid region', async () => {
			const res = await client.stats[':region'].$get({
				param: {
					// @ts-expect-error Intentional invalid param
					region: 'invalid',
				},
				query: { timespan: '30d' },
			});

			// Note: Invalid regions are handled by the default hook, so typed status codes aren't correct.
			expect(res.status).toBe(404 as 200);
		});
	});
});
