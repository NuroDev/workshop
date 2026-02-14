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

		it('should return 400 for invalid query params', async () => {
			const response1 = await client.matches.$get({
				query: { limit: '-1' },
			});
			expect(response1.status).toBe(400);

			const response2 = await client.matches.$get({
				query: { cursor: 'abc' },
			});
			expect(response2.status).toBe(400);

			const response3 = await client.matches.$get({
				query: { limit: '200' },
			});
			expect(response3.status).toBe(400);
		});
	});
});
