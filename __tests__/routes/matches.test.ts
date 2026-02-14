import { env } from 'cloudflare:test';
import { drizzle } from 'drizzle-orm/d1';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import * as schema from '~/db/schema';
import { app } from '~/router';

const client = testClient(app, env);
const db = drizzle(env.DB, { schema });

function createMatch(
	id: number,
	overrides: Partial<typeof schema.matches.$inferInsert> = {},
) {
	return {
		id,
		url: `/match/${id}/team-a-vs-team-b`,
		status: 'completed' as const,
		...overrides,
	};
}

describe('routes', () => {
	describe('GET /matches', () => {
		beforeEach(async () => {
			await db.delete(schema.matches);
			await db.delete(schema.events);
		});

		it('should return 200 with empty data when no matches exist', async () => {
			const response = await client.matches.$get({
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

		it('should return paginated matches', async () => {
			await db
				.insert(schema.matches)
				.values([createMatch(100), createMatch(200), createMatch(300)]);

			const response = await client.matches.$get({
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
				.insert(schema.matches)
				.values([createMatch(10), createMatch(20), createMatch(30)]);

			// Fetch with limit larger than total — no cursor
			const response1 = await client.matches.$get({
				query: { limit: '10' },
			});
			const json1 = await response1.json();

			expect(json1.data).toHaveLength(3);
			expect(json1.cursor).toBeNull();

			// Fetch with limit=2 — cursor should be the last returned item's ID
			const response2 = await client.matches.$get({
				query: { limit: '2' },
			});
			const json2 = await response2.json();

			expect(json2.data).toHaveLength(2);
			expect(json2.data?.[0]?.id).toBe(30);
			expect(json2.data?.[1]?.id).toBe(20);
			expect(json2.cursor).toBe(20);

			// Use cursor to fetch next page — id < 20 returns [10]
			const response3 = await client.matches.$get({
				query: { limit: '2', cursor: '20' },
			});
			const json3 = await response3.json();

			expect(json3.data).toHaveLength(1);
			expect(json3.data?.[0]?.id).toBe(10);
			expect(json3.cursor).toBeNull();
		});

		it('should filter by `status`', async () => {
			await db
				.insert(schema.matches)
				.values([
					createMatch(1, { status: 'completed' }),
					createMatch(2, { status: 'live' }),
					createMatch(3, { status: 'upcoming' }),
					createMatch(4, { status: 'completed' }),
				]);

			const response = await client.matches.$get({
				query: {
					status: 'completed',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(response.status).toBe(200);
			expect(json.data).toHaveLength(2);
			expect(json.data?.every((m) => m.status === 'completed')).toBe(true);
		});

		it('should filter by `eventId`', async () => {
			await db.insert(schema.events).values([
				{ id: 100, title: 'Event A', url: '/event/100' },
				{ id: 200, title: 'Event B', url: '/event/200' },
			]);
			await db
				.insert(schema.matches)
				.values([
					createMatch(1, { eventId: 100 }),
					createMatch(2, { eventId: 200 }),
					createMatch(3, { eventId: 100 }),
				]);

			const response = await client.matches.$get({
				query: { eventId: '100' },
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(response.status).toBe(200);
			expect(json.data).toHaveLength(2);
			expect(json.data?.every((m) => m.eventId === 100)).toBe(true);
		});

		it('should combine `status` and `eventId` filters', async () => {
			await db.insert(schema.events).values([
				{ id: 100, title: 'Event A', url: '/event/100' },
				{ id: 200, title: 'Event B', url: '/event/200' },
			]);
			await db
				.insert(schema.matches)
				.values([
					createMatch(1, { status: 'completed', eventId: 100 }),
					createMatch(2, { status: 'live', eventId: 100 }),
					createMatch(3, { status: 'completed', eventId: 200 }),
				]);

			const response = await client.matches.$get({
				query: {
					eventId: '100',
					status: 'completed',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(response.status).toBe(200);
			expect(json.data).toHaveLength(1);
			expect(json.data?.[0]?.id).toBe(1);
		});

		it('should return empty data when filter matches nothing', async () => {
			await db.insert(schema.matches).values([
				createMatch(1, {
					status: 'completed',
				}),
			]);

			const response = await client.matches.$get({
				query: {
					status: 'live',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(response.status).toBe(200);
			expect(json.data).toHaveLength(0);
			expect(json.cursor).toBeNull();
		});

		it('should paginate filtered results', async () => {
			await db
				.insert(schema.matches)
				.values([
					createMatch(1, { status: 'completed' }),
					createMatch(2, { status: 'live' }),
					createMatch(3, { status: 'completed' }),
					createMatch(4, { status: 'completed' }),
				]);

			const firstPageResponse = await client.matches.$get({
				query: {
					limit: '2',
					status: 'completed',
				},
			});

			expect(firstPageResponse.ok).toBe(true);
			expect(firstPageResponse.status).toBe(200);

			const firstPageJson = await firstPageResponse.json();

			expect(firstPageJson.data).toHaveLength(2);
			expect(firstPageJson.data?.[0]?.id).toBe(4);
			expect(firstPageJson.data?.[1]?.id).toBe(3);
			expect(firstPageJson.cursor).toBe(3);

			// Next page with cursor
			const secondPageResponse = await client.matches.$get({
				query: {
					cursor: '3',
					limit: '2',
					status: 'completed',
				},
			});

			expect(firstPageResponse.ok).toBe(true);
			expect(firstPageResponse.status).toBe(200);

			const secondPageJson = await secondPageResponse.json();

			expect(secondPageJson.data).toHaveLength(1);
			expect(secondPageJson.data?.[0]?.id).toBe(1);
			expect(secondPageJson.cursor).toBeNull();
		});

		it('should not include `createdAt` or `updatedAt` in response', async () => {
			await db.insert(schema.matches).values([createMatch(1)]);

			const response = await client.matches.$get({ query: {} });

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(1);
			expect(json.data?.[0]).not.toHaveProperty('createdAt');
			expect(json.data?.[0]).not.toHaveProperty('updatedAt');
		});

		it('should return empty when cursor is past all data', async () => {
			await db.insert(schema.matches).values([createMatch(10), createMatch(20)]);

			const response = await client.matches.$get({
				query: {
					cursor: '5',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(response.status).toBe(200);
			expect(json.data).toHaveLength(0);
			expect(json.cursor).toBeNull();
		});

		it('should return 400 for invalid query params', async () => {
			const negativeLimitResponse = await client.matches.$get({
				query: {
					limit: '-1',
				},
			});
			expect(negativeLimitResponse.status).toBe(400);

			const invalidCursorResponse = await client.matches.$get({
				query: {
					cursor: 'abc',
				},
			});
			expect(invalidCursorResponse.status).toBe(400);

			const largeLimitResponse = await client.matches.$get({
				query: {
					limit: '200',
				},
			});
			expect(largeLimitResponse.status).toBe(400);

			const zeroLimitResponse = await client.matches.$get({
				query: {
					limit: '0',
				},
			});
			expect(zeroLimitResponse.status).toBe(400);

			const zeroCursorResponse = await client.matches.$get({
				query: {
					cursor: '0',
				},
			});
			expect(zeroCursorResponse.status).toBe(400);

			const negativeEventIdResponse = await client.matches.$get({
				query: {
					eventId: '-1',
				},
			});
			expect(negativeEventIdResponse.status).toBe(400);

			const invalidStatusResponse = await client.matches.$get({
				query: {
					// @ts-expect-error Intentionally providing an invalid status
					status: 'invalid',
				},
			});
			expect(invalidStatusResponse.status).toBe(400);
		});
	});

	describe('GET /matches/:id', () => {
		beforeEach(async () => {
			await db.delete(schema.matches);
		});

		it('should return 200 with match data when match exists', async () => {
			await db.insert(schema.matches).values([createMatch(100)]);

			const response = await client.matches[':id'].$get({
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

		it('should return 404 when match does not exist', async () => {
			const response = await client.matches[':id'].$get({
				param: {
					id: '999',
				},
			});

			expect(response.ok).toBe(false);
			expect(response.status).toBe(404);

			const json = await response.json();

			expect(json.data).toBeNull();
			expect(json.error?.message).toBe('Match not found');
		});

		it('should not include createdAt or updatedAt in response', async () => {
			await db.insert(schema.matches).values([createMatch(100)]);

			const response = await client.matches[':id'].$get({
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
			const zeroResponse = await client.matches[':id'].$get({
				param: {
					id: '0',
				},
			});
			expect(zeroResponse.status).toBe(400);

			const negativeResponse = await client.matches[':id'].$get({
				param: {
					id: '-1',
				},
			});
			expect(negativeResponse.status).toBe(400);

			const nonNumericResponse = await client.matches[':id'].$get({
				param: {
					id: 'abc',
				},
			});
			expect(nonNumericResponse.status).toBe(400);
		});

		it('should return all expected fields in response data', async () => {
			await db.insert(schema.matches).values([
				createMatch(100, {
					bestOf: 3,
					patch: '9.08',
					scoreTeam1: 2,
					scoreTeam2: 1,
				}),
			]);

			const response = await client.matches[':id'].$get({
				param: {
					id: '100',
				},
			});

			expect(response.ok).toBe(true);

			const json = await response.json();
			const data = json.data;

			expect(data).toHaveProperty('bestOf');
			expect(data).toHaveProperty('eventId');
			expect(data).toHaveProperty('id');
			expect(data).toHaveProperty('patch');
			expect(data).toHaveProperty('scheduledAt');
			expect(data).toHaveProperty('scoreTeam1');
			expect(data).toHaveProperty('scoreTeam2');
			expect(data).toHaveProperty('status');
			expect(data).toHaveProperty('team1Id');
			expect(data).toHaveProperty('team2Id');
			expect(data).toHaveProperty('url');
		});
	});
});
