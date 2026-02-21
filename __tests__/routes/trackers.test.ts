import { env } from 'cloudflare:test';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { db, schema } from '~/db';
import { app } from '~/router';

const client = testClient(app, env);

const AUTH_HEADER = { Authorization: `Bearer ${env.API_TOKEN}` };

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

function createTeam(
	id: number,
	overrides: Partial<typeof schema.teams.$inferInsert> = {},
) {
	return {
		id,
		name: `Team ${id}`,
		...overrides,
	};
}

describe('routes', () => {
	describe('GET /trackers', () => {
		beforeEach(async () => {
			await db.batch([
				db.delete(schema.playerMatchMapStats),
				db.delete(schema.matchMapScores),
				db.delete(schema.matchMaps),
				db.delete(schema.matchTeams),
				db.delete(schema.matches),
				db.delete(schema.events),
				db.delete(schema.teams),
			]);
		});

		it('should return 401 when no Authorization header is provided', async () => {
			const response = await client.trackers.$get();

			expect(response.ok).toBe(false);
			expect(response.status).toBe(401);
		});

		it('should return 401 when Bearer token is invalid', async () => {
			const response = await client.trackers.$get(
				{},
				{
					headers: {
						Authorization: 'Bearer wrong-token',
					},
				},
			);

			expect(response.ok).toBe(false);
			expect(response.status).toBe(401);
		});

		it('should return 200 with empty data when no active matches exist', async () => {
			const response = await client.trackers.$get({}, { headers: AUTH_HEADER });

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json).toMatchObject({
				data: [],
				error: null,
			});
		});

		it('should only return live and upcoming matches', async () => {
			await db
				.insert(schema.matches)
				.values([
					createMatch(1, { status: 'live' }),
					createMatch(2, { status: 'upcoming' }),
					createMatch(3, { status: 'completed' }),
					createMatch(4, { status: 'live' }),
				]);

			const response = await client.trackers.$get({}, { headers: AUTH_HEADER });

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(3);
			expect(
				json.data?.every((m) => m.status === 'live' || m.status === 'upcoming'),
			).toBe(true);
		});

		it('should include updatedAt for staleness detection', async () => {
			await db.insert(schema.matches).values([createMatch(1, { status: 'live' })]);

			const response = await client.trackers.$get({}, { headers: AUTH_HEADER });

			expect(response.ok).toBe(true);

			const json = await response.json();

			expect(json.data).toHaveLength(1);
			expect(json.data?.[0]).toHaveProperty('updatedAt');
			expect(typeof json.data?.[0]?.updatedAt).toBe('string');
		});

		it('should include inline team objects', async () => {
			await db.batch([
				db.insert(schema.teams).values([
					createTeam(10, {
						name: 'Sentinels',
					}),
					createTeam(20, {
						name: 'Fnatic',
					}),
				]),
				db.insert(schema.matches).values([
					createMatch(1, {
						status: 'live',
					}),
				]),
				db.insert(schema.matchTeams).values([
					{
						matchId: 1,
						position: 1,
						score: 5,
						teamId: 10,
					},
					{
						matchId: 1,
						position: 2,
						score: 3,
						teamId: 20,
					},
				]),
			]);

			const response = await client.trackers.$get({}, { headers: AUTH_HEADER });

			expect(response.ok).toBe(true);

			const json = await response.json();
			const tracker = json.data?.[0];

			expect(tracker?.teams[0]).toMatchObject({
				id: 10,
				logo: null,
				name: 'Sentinels',
				score: 5,
			});
			expect(tracker?.teams[1]).toMatchObject({
				id: 20,
				logo: null,
				name: 'Fnatic',
				score: 3,
			});
		});

		it('should order results by updatedAt descending', async () => {
			const earlier = new Date('2025-01-01T00:00:00Z');
			const later = new Date('2025-06-01T00:00:00Z');

			await db
				.insert(schema.matches)
				.values([
					createMatch(1, { status: 'live', updatedAt: earlier }),
					createMatch(2, { status: 'live', updatedAt: later }),
				]);

			const response = await client.trackers.$get({}, { headers: AUTH_HEADER });

			expect(response.ok).toBe(true);

			const json = await response.json();

			expect(json.data).toHaveLength(2);
			expect(json.data?.[0]).toMatchObject({ id: 2 });
			expect(json.data?.[1]).toMatchObject({ id: 1 });
		});
	});

	describe('POST /trackers/:id', () => {
		it('should return 401 when no Authorization header is provided', async () => {
			const response = await client.trackers[':id'].$post({
				param: { id: '12345' },
				json: { slug: 'test-slug' },
			});

			expect(response.ok).toBe(false);
			expect(response.status).toBe(401);
		});

		it('should return 401 when Bearer token is invalid', async () => {
			const response = await client.trackers[':id'].$post(
				{
					param: { id: '12345' },
					json: { slug: 'test-slug' },
				},
				{
					headers: {
						Authorization: 'Bearer wrong-token',
					},
				},
			);

			expect(response.ok).toBe(false);
			expect(response.status).toBe(401);
		});

		it('should pass auth and attempt to start tracking', async () => {
			const response = await client.trackers[':id'].$post(
				{
					param: { id: '12345' },
					json: { slug: 'sentinels-vs-fnatic' },
				},
				{ headers: AUTH_HEADER },
			);

			// Passes auth — may fail downstream since VLR.gg isn't available in tests,
			// but should not be a 401/403
			expect(response.status).not.toBe(401);
			expect(response.status).not.toBe(403);
		});

		it('should return 400 for invalid ID', async () => {
			const response = await client.trackers[':id'].$post(
				{
					param: { id: '0' },
					json: { slug: 'test-slug' },
				},
				{ headers: AUTH_HEADER },
			);

			expect(response.status).toBe(400);
		});
	});

	describe('DELETE /trackers/:id', () => {
		it('should return 401 when no Authorization header is provided', async () => {
			const response = await client.trackers[':id'].$delete({
				param: { id: '12345' },
			});

			expect(response.ok).toBe(false);
			expect(response.status).toBe(401);
		});

		it('should return 401 when Bearer token is invalid', async () => {
			const response = await client.trackers[':id'].$delete(
				{
					param: { id: '12345' },
				},
				{
					headers: {
						Authorization: 'Bearer wrong-token',
					},
				},
			);

			expect(response.ok).toBe(false);
			expect(response.status).toBe(401);
		});

		it('should pass auth and attempt to stop tracking', async () => {
			const response = await client.trackers[':id'].$delete(
				{
					param: { id: '12345' },
				},
				{ headers: AUTH_HEADER },
			);

			// Passes auth — the DO may or may not exist,
			// but should not be a 401/403
			expect(response.status).not.toBe(401);
			expect(response.status).not.toBe(403);
		});

		it('should return 400 for invalid ID', async () => {
			const response = await client.trackers[':id'].$delete(
				{
					param: { id: '-5' },
				},
				{ headers: AUTH_HEADER },
			);

			expect(response.status).toBe(400);
		});
	});
});
