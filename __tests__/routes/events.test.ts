import { env } from 'cloudflare:test';
import { drizzle } from 'drizzle-orm/d1';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import * as schema from '~/db/schema';
import { app } from '~/router';

const client = testClient(app, env);
const db = drizzle(env.DB, { schema });

function createEvent(
	id: number,
	overrides: Partial<typeof schema.events.$inferInsert> = {},
) {
	return {
		id,
		title: `Event ${id}`,
		url: `/event/${id}/event-name`,
		...overrides,
	};
}

describe('routes', () => {
	describe('GET /events', () => {
		beforeEach(async () => {
			await db.delete(schema.events);
		});

		it('should return 200 with empty data when no events exist', async () => {
			const response = await client.events.$get({
				query: {},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json).toMatchObject({
				cursor: null,
				data: [],
				error: null,
			});
		});

		it('should return paginated events', async () => {
			await db
				.insert(schema.events)
				.values([createEvent(100), createEvent(200), createEvent(300)]);

			const response = await client.events.$get({
				query: {
					limit: '2',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(2);

			// Ordered by desc ID
			expect(json.data?.[0]?.id).toBe(300);
			expect(json.data?.[1]?.id).toBe(200);

			// Cursor is the last returned item's ID
			expect(json.cursor).toBe(200);
		});

		it('should include cursor when more results exist', async () => {
			await db
				.insert(schema.events)
				.values([createEvent(10), createEvent(20), createEvent(30)]);

			// Fetch with limit larger than total — no cursor
			const response1 = await client.events.$get({
				query: {
					limit: '10',
				},
			});
			const json1 = await response1.json();

			expect(json1.data).toHaveLength(3);
			expect(json1.cursor).toBeNull();

			// Fetch with limit=2 — cursor should be the last returned item's ID
			const response2 = await client.events.$get({
				query: {
					limit: '2',
				},
			});
			const json2 = await response2.json();

			expect(json2.data).toHaveLength(2);
			expect(json2.data?.[0]?.id).toBe(30);
			expect(json2.data?.[1]?.id).toBe(20);
			expect(json2.cursor).toBe(20);

			// Use cursor to fetch next page — id < 20 returns [10]
			const response3 = await client.events.$get({
				query: {
					cursor: '20',
					limit: '2',
				},
			});
			const json3 = await response3.json();

			expect(json3.data).toHaveLength(1);
			expect(json3.data?.[0]?.id).toBe(10);
			expect(json3.cursor).toBeNull();
		});

		it('should filter by `status`', async () => {
			await db.insert(schema.events).values([
				createEvent(1, {
					status: 'completed',
				}),
				createEvent(2, {
					status: 'ongoing',
				}),
				createEvent(3, {
					status: 'upcoming',
				}),
				createEvent(4, {
					status: 'completed',
				}),
			]);

			const response = await client.events.$get({
				query: {
					status: 'completed',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(2);
			expect(json.data?.every((e) => e.status === 'completed')).toBe(true);
		});

		it('should filter by `region`', async () => {
			await db.insert(schema.events).values([
				createEvent(1, {
					region: 'North America',
				}),
				createEvent(2, {
					region: 'Europe',
				}),
				createEvent(3, {
					region: 'North America',
				}),
			]);

			const response = await client.events.$get({
				query: {
					region: 'North America',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(2);
			expect(json.data?.every((e) => e.region === 'North America')).toBe(true);
		});

		it('should return empty data when filter matches nothing', async () => {
			await db.insert(schema.events).values([
				createEvent(1, {
					status: 'completed',
				}),
			]);

			const response = await client.events.$get({
				query: {
					status: 'ongoing',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(0);
			expect(json.cursor).toBeNull();
		});

		it('should not include `createdAt` or `updatedAt` in response', async () => {
			await db.insert(schema.events).values([createEvent(1)]);

			const response = await client.events.$get({
				query: {},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(1);
			expect(json.data?.[0]).not.toHaveProperty('createdAt');
			expect(json.data?.[0]).not.toHaveProperty('updatedAt');
		});

		it('should return 400 for invalid query params', async () => {
			const negativeLimitResponse = await client.events.$get({
				query: {
					limit: '-1',
				},
			});
			expect(negativeLimitResponse.status).toBe(400);

			const invalidCursorResponse = await client.events.$get({
				query: {
					cursor: 'abc',
				},
			});
			expect(invalidCursorResponse.status).toBe(400);

			const largeLimitResponse = await client.events.$get({
				query: {
					limit: '200',
				},
			});
			expect(largeLimitResponse.status).toBe(400);

			const zeroLimitResponse = await client.events.$get({
				query: {
					limit: '0',
				},
			});
			expect(zeroLimitResponse.status).toBe(400);

			const zeroCursorResponse = await client.events.$get({
				query: {
					cursor: '0',
				},
			});
			expect(zeroCursorResponse.status).toBe(400);

			const invalidStatusResponse = await client.events.$get({
				query: {
					// @ts-expect-error Intentionally providing an invalid status
					status: 'invalid',
				},
			});
			expect(invalidStatusResponse.status).toBe(400);
		});
	});

	describe('GET /events/:id', () => {
		beforeEach(async () => {
			await db.delete(schema.events);
		});

		it('should return 200 with event data when event exists', async () => {
			await db.insert(schema.events).values([createEvent(100)]);

			const response = await client.events[':id'].$get({
				param: {
					id: '100',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toBeTruthy();
			expect(json.data?.id).toBe(100);
			expect(json.error).toBeNull();
		});

		it('should return 404 when event does not exist', async () => {
			const response = await client.events[':id'].$get({
				param: {
					id: '999',
				},
			});

			expect(response.ok).toBe(false);
			expect(response.status).toBe(404);

			const json = await response.json();

			expect(json.data).toBeNull();
			expect(json.error?.message).toBe('Event not found');
		});

		it('should not include createdAt or updatedAt in response', async () => {
			await db.insert(schema.events).values([createEvent(100)]);

			const response = await client.events[':id'].$get({
				param: {
					id: '100',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).not.toHaveProperty('createdAt');
			expect(json.data).not.toHaveProperty('updatedAt');
		});

		it('should return 400 for invalid ID', async () => {
			const zeroResponse = await client.events[':id'].$get({
				param: {
					id: '0',
				},
			});
			expect(zeroResponse.status).toBe(400);

			const negativeResponse = await client.events[':id'].$get({
				param: {
					id: '-1',
				},
			});
			expect(negativeResponse.status).toBe(400);

			const nonNumericResponse = await client.events[':id'].$get({
				param: {
					id: 'abc',
				},
			});
			expect(nonNumericResponse.status).toBe(400);
		});

		it('should return all expected fields in response data', async () => {
			await db.insert(schema.events).values([
				createEvent(100, {
					dateEnd: '2025-03-15',
					dateStart: '2025-03-01',
					logo: 'https://example.com/logo.png',
					prize: '$100,000',
					region: 'North America',
					status: 'completed',
					tier: 'S',
				}),
			]);

			const response = await client.events[':id'].$get({
				param: {
					id: '100',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveProperty('dateEnd');
			expect(json.data).toHaveProperty('dateStart');
			expect(json.data).toHaveProperty('id');
			expect(json.data).toHaveProperty('logo');
			expect(json.data).toHaveProperty('prize');
			expect(json.data).toHaveProperty('region');
			expect(json.data).toHaveProperty('status');
			expect(json.data).toHaveProperty('tier');
			expect(json.data).toHaveProperty('title');
			expect(json.data).toHaveProperty('url');
		});
	});
});
