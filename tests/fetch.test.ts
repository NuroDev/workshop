import { env } from 'cloudflare:test';
import { testClient } from 'hono/testing';
import { describe, expect, it } from 'vitest';

import { app } from '~/fetch';

const client = testClient(app, env);

describe('fetch', () => {
	describe('GET /health', () => {
		it('should return 200 for a healthy service', async () => {
			const response = await client.health.$get();

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json).toMatchObject({
				data: null,
				error: null,
			});
		});

		it('should return 404 for unknown route', async () => {
			const response = await app.request('/unknown');

			expect(response.ok).toBe(false);
			expect(response.status).toBe(404);

			const text = await response.text();

			expect(text).toBe('404 Not Found');
		});
	});

	describe('GET /', () => {
		it('should return 200 for the Scalar UI', async () => {
			const response = await client.index.$get();

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toMatch(/text\/html/);

			const html = await response.text();

			expect(html).toMatchSnapshot();
		});
	});

	// describe('GET /events', () => {
	// 	it('should return with an empty events list when no data exists', async () => {
	// 		await env.DB.exec('DELETE FROM events;');

	// 		const response = await client.events.$get({
	// 			query: {},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();

	// 		expect(json).toMatchObject({
	// 			cursor: null,
	// 			data: [],
	// 			error: null,
	// 		});
	// 	});

	// 	it('should return all events with default parameters (desc order, limit 20)', async () => {
	// 		const response = await client.events.$get({
	// 			query: {},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(5);
	// 		expect(json.error).toBe(null);
	// 		expect(json.cursor).toBe(null); // No cursor when results < limit
	// 		// Should be in descending order by `dateStart` (newest first)
	// 		expect(json.data[0].title).toBe('Valorant Masters Bangkok 2025');
	// 		expect(json.data[1].title).toBe('VCT 2025: Pacific Kickoff');
	// 		expect(json.data[2].title).toBe('VCT 2025: Americas Kickoff');
	// 		expect(json.data[3].title).toBe('Valorant Champions 2024');
	// 		expect(json.data[4].title).toBe('Champions Tour 2023: Masters Tokyo');
	// 	});

	// 	it('should respect custom limit parameter', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				limit: 2,
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(2);
	// 		expect(json.cursor).toBeTruthy(); // Should have cursor when more results available
	// 		expect(json.data[0].title).toBe('Valorant Masters Bangkok 2025');
	// 		expect(json.data[1].title).toBe('VCT 2025: Pacific Kickoff');
	// 	});

	// 	it('should enforce maximum limit of 100', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				limit: 150,
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();

	// 		expect(json).toMatchObject({
	// 			cursor: null,
	// 			data: null,
	// 			error: {
	// 				message: '✖ Too big: expected number to be <=100\n  → at limit',
	// 			},
	// 		});
	// 	});

	// 	it('should reject negative limit', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				limit: -5,
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();

	// 		expect(json).toMatchObject({
	// 			cursor: null,
	// 			data: null,
	// 			error: {
	// 				message: '✖ Too small: expected number to be >0\n  → at limit',
	// 			},
	// 		});
	// 	});

	// 	it('should reject zero limit', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				limit: 0,
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();

	// 		expect(json).toMatchObject({
	// 			cursor: null,
	// 			data: null,
	// 			error: {
	// 				message: '✖ Too small: expected number to be >0\n  → at limit',
	// 			},
	// 		});
	// 	});

	// 	it('should return events in ascending order when order=asc', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				order: 'asc',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(5);
	// 		// Should be in ascending order by `dateStart` (oldest first)
	// 		expect(json.data[0].title).toBe('Champions Tour 2023: Masters Tokyo');
	// 		expect(json.data[1].title).toBe('Valorant Champions 2024');
	// 		expect(json.data[2].title).toBe('VCT 2025: Americas Kickoff');
	// 		expect(json.data[3].title).toBe('VCT 2025: Pacific Kickoff');
	// 		expect(json.data[4].title).toBe('Valorant Masters Bangkok 2025');
	// 	});

	// 	it('should filter by status=completed', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				status: 'completed',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(2);
	// 		expect(json.data.every((event) => event.status === 'completed')).toBe(true);
	// 		expect(json.data[0].title).toBe('Valorant Champions 2024');
	// 		expect(json.data[1].title).toBe('Champions Tour 2023: Masters Tokyo');
	// 	});

	// 	it('should filter by status=upcoming', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				status: 'upcoming',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(3);
	// 		expect(json.data.every((event) => event.status === 'upcoming')).toBe(true);
	// 		expect(json.data[0].title).toBe('Valorant Masters Bangkok 2025');
	// 		expect(json.data[1].title).toBe('VCT 2025: Pacific Kickoff');
	// 		expect(json.data[2].title).toBe('VCT 2025: Americas Kickoff');
	// 	});

	// 	it('should handle cursor-based pagination (descending)', async () => {
	// 		const firstResponse = await client.events.$get({
	// 			query: {
	// 				limit: 2,
	// 				order: 'desc',
	// 			},
	// 		});

	// 		expect(firstResponse.ok).toBe(true);
	// 		expect(firstResponse.status).toBe(200);

	// 		const firstJson = await firstResponse.json();
	// 		if (!firstJson.data) throw new Error('No data returned');

	// 		expect(firstJson.data).toHaveLength(2);
	// 		expect(firstJson.cursor).toBeTruthy();

	// 		const secondResponse = await client.events.$get({
	// 			query: {
	// 				limit: 2,
	// 				order: 'desc',
	// 				cursor: firstJson.cursor,
	// 			},
	// 		});

	// 		expect(secondResponse.ok).toBe(true);
	// 		expect(secondResponse.status).toBe(200);

	// 		const secondJson = await secondResponse.json();
	// 		if (!secondJson.data) throw new Error('No data returned');

	// 		expect(secondJson.data).toHaveLength(2);
	// 		expect(secondJson.data[0].id).not.toBe(firstJson.data[0].id);
	// 		expect(secondJson.data[0].id).not.toBe(firstJson.data[1].id);
	// 	});

	// 	it('should handle cursor-based pagination (ascending)', async () => {
	// 		const firstResponse = await client.events.$get({
	// 			query: {
	// 				limit: 2,
	// 				order: 'asc',
	// 			},
	// 		});

	// 		expect(firstResponse.ok).toBe(true);
	// 		expect(firstResponse.status).toBe(200);

	// 		const firstJson = await firstResponse.json();
	// 		if (!firstJson.data) throw new Error('No data returned');

	// 		expect(firstJson.data).toHaveLength(2);
	// 		expect(firstJson.cursor).toBeTruthy();
	// 		expect(firstJson.data[0].title).toBe('Champions Tour 2023: Masters Tokyo');

	// 		const secondResponse = await client.events.$get({
	// 			query: {
	// 				cursor: firstJson.cursor,
	// 				limit: 2,
	// 				order: 'asc',
	// 			},
	// 		});

	// 		expect(secondResponse.ok).toBe(true);
	// 		expect(secondResponse.status).toBe(200);

	// 		const secondJson = await secondResponse.json();
	// 		if (!secondJson.data) throw new Error('No data returned');

	// 		expect(secondJson.data).toHaveLength(2);
	// 		expect(secondJson.data[0].title).toBe('VCT 2025: Americas Kickoff');
	// 	});

	// 	it('should combine status filter with pagination', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				limit: 2,
	// 				status: 'upcoming',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(2);
	// 		expect(json.data.every((event) => event.status === 'upcoming')).toBe(true);
	// 		// Should have cursor since there are 3 upcoming events
	// 		expect(json.cursor).toBeTruthy();
	// 	});

	// 	it('should return null cursor when reaching end of results', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				limit: 10,
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(5);
	// 		expect(json.cursor).toBe(null);
	// 	});

	// 	it('should reject invalid cursor format', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				cursor: 'invalid-date-format',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();
	// 		if (!json.error) throw new Error('No error returned');

	// 		expect(json).toMatchObject({
	// 			cursor: null,
	// 			data: null,
	// 			error: {
	// 				message: '✖ Invalid ISO datetime\n  → at cursor',
	// 			},
	// 		});
	// 	});

	// 	it('should reject invalid order value', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				// @ts-expect-error - Testing validation
	// 				order: 'invalid',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();
	// 		if (!json.error) throw new Error('No error returned');

	// 		expect(json).toMatchObject({
	// 			cursor: null,
	// 			data: null,
	// 			error: {
	// 				message:
	// 					'✖ Invalid option: expected one of "asc"|"desc"\n  → at order',
	// 			},
	// 		});
	// 	});

	// 	it('should reject invalid status value', async () => {
	// 		const response = await client.events.$get({
	// 			query: {
	// 				// @ts-expect-error - Testing validation
	// 				status: 'invalid',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();
	// 		if (!json.error) throw new Error('No error returned');

	// 		expect(json).toMatchObject({
	// 			cursor: null,
	// 			data: null,
	// 			error: {
	// 				message:
	// 					'✖ Invalid option: expected one of "completed"|"upcoming"\n  → at status',
	// 			},
	// 		});
	// 	});

	// 	it('should return correct event structure', async () => {
	// 		const response = await client.events.$get({
	// 			query: { limit: 1 },
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveLength(1);
	// 		const event = json.data[0];

	// 		expect(event).toHaveProperty('id');
	// 		expect(event).toHaveProperty('title');
	// 		expect(event).toHaveProperty('status');
	// 		expect(event).toHaveProperty('dateStart');
	// 		expect(event).toHaveProperty('dateEnd');
	// 		expect(event).toHaveProperty('logo');
	// 		expect(event).toHaveProperty('url');
	// 		expect(event).toHaveProperty('regionCode');
	// 		expect(event).toHaveProperty('prize');

	// 		expect(event).not.toHaveProperty('createdAt');
	// 		expect(event).not.toHaveProperty('updatedAt');

	// 		expect(typeof event.id).toBe('number');
	// 		expect(typeof event.title).toBe('string');
	// 		expect(['completed', 'upcoming']).toContain(event.status);
	// 	});
	// });

	// describe('GET /events/:id', () => {
	// 	it('should return a single event by valid ID', async () => {
	// 		const response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '1494',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();

	// 		expect(json).toMatchObject({
	// 			data: {
	// 				id: 1494,
	// 				title: 'Champions Tour 2023: Masters Tokyo',
	// 				status: 'completed',
	// 				regionCode: 'jp',
	// 				prize: 1000000,
	// 				url: 'https://www.vlr.gg/event/1494/champions-tour-2023-masters-tokyo',
	// 				logo: 'https://owcdn.net/img/603bfd7bf3f54.png',
	// 			},
	// 			error: null,
	// 		});
	// 	});

	// 	it('should return correct event structure with all required fields', async () => {
	// 		const response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '2097',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(true);
	// 		expect(response.status).toBe(200);

	// 		const json = await response.json();
	// 		if (!json.data) throw new Error('No data returned');

	// 		expect(json.data).toHaveProperty('id');
	// 		expect(json.data).toHaveProperty('title');
	// 		expect(json.data).toHaveProperty('status');
	// 		expect(json.data).toHaveProperty('dateStart');
	// 		expect(json.data).toHaveProperty('dateEnd');
	// 		expect(json.data).toHaveProperty('logo');
	// 		expect(json.data).toHaveProperty('url');
	// 		expect(json.data).toHaveProperty('regionCode');
	// 		expect(json.data).toHaveProperty('prize');

	// 		expect(json.data).not.toHaveProperty('createdAt');
	// 		expect(json.data).not.toHaveProperty('updatedAt');

	// 		expect(typeof json.data.id).toBe('number');
	// 		expect(typeof json.data.title).toBe('string');
	// 		expect(['completed', 'upcoming']).toContain(json.data.status);
	// 	});

	// 	it('should return 404 when event does not exist', async () => {
	// 		const response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '9999',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(404);

	// 		const json = await response.json();

	// 		expect(json).toMatchObject({
	// 			data: null,
	// 			error: null,
	// 		});
	// 	});

	// 	it('should reject negative ID', async () => {
	// 		const response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '-1',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();
	// 		if (!json.error) throw new Error('No error returned');

	// 		expect(json).toMatchObject({
	// 			data: null,
	// 			error: {
	// 				message: '✖ Too small: expected number to be >0\n  → at id',
	// 			},
	// 		});
	// 	});

	// 	it('should reject zero ID', async () => {
	// 		const response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '0',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();
	// 		if (!json.error) throw new Error('No error returned');

	// 		expect(json).toMatchObject({
	// 			data: null,
	// 			error: {
	// 				message: '✖ Too small: expected number to be >0\n  → at id',
	// 			},
	// 		});
	// 	});

	// 	it('should reject non-integer ID', async () => {
	// 		const response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '1.5',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();
	// 		if (!json.error) throw new Error('No error returned');

	// 		expect(json).toMatchObject({
	// 			data: null,
	// 			error: {
	// 				message: '✖ Invalid input: expected int, received number\n  → at id',
	// 			},
	// 		});
	// 	});

	// 	it('should reject non-numeric ID', async () => {
	// 		const response = await client.events[':id'].$get({
	// 			param: {
	// 				id: 'abc',
	// 			},
	// 		});

	// 		expect(response.ok).toBe(false);
	// 		expect(response.status).toBe(400);

	// 		const json = await response.json();
	// 		if (!json.error) throw new Error('No error returned');

	// 		expect(json).toMatchObject({
	// 			data: null,
	// 			error: {
	// 				message: '✖ Invalid input: expected number, received NaN\n  → at id',
	// 			},
	// 		});
	// 	});

	// 	it('should retrieve different events correctly', async () => {
	// 		const event3Response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '2274',
	// 			},
	// 		});

	// 		expect(event3Response.ok).toBe(true);
	// 		expect(event3Response.status).toBe(200);

	// 		const event3Json = await event3Response.json();

	// 		expect(event3Json.data?.title).toBe('VCT 2025: Americas Kickoff');
	// 		expect(event3Json.data?.status).toBe('upcoming');

	// 		const event5Response = await client.events[':id'].$get({
	// 			param: {
	// 				id: '2281',
	// 			},
	// 		});

	// 		expect(event5Response.ok).toBe(true);
	// 		const event5Json = await event5Response.json();
	// 		expect(event5Json.data?.title).toBe('Valorant Masters Bangkok 2025');
	// 		expect(event5Json.data?.status).toBe('upcoming');
	// 	});
	// });
});
