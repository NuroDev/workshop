import { env, fetchMock } from 'cloudflare:test';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { db, schema } from '~/db';
import { app } from '~/router';

const client = testClient(app, env);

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
	describe('GET /matches', () => {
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

			expect(json).toMatchObject({
				cursor: 200,
				data: [
					{
						id: 300,
					},
					{
						id: 200,
					},
				],
			});
			expect(json.data).toHaveLength(2);
		});

		it('should include cursor when more results exist', async () => {
			await db
				.insert(schema.matches)
				.values([createMatch(10), createMatch(20), createMatch(30)]);

			// Fetch with limit larger than total — no cursor
			const response1 = await client.matches.$get({
				query: {
					limit: '10',
				},
			});
			const json1 = await response1.json();

			expect(json1).toMatchObject({
				cursor: null,
			});
			expect(json1.data).toHaveLength(3);

			// Fetch with limit=2 — cursor should be the last returned item's ID
			const response2 = await client.matches.$get({
				query: {
					limit: '2',
				},
			});
			const json2 = await response2.json();

			expect(json2).toMatchObject({
				cursor: 20,
				data: [
					{
						id: 30,
					},
					{
						id: 20,
					},
				],
			});
			expect(json2.data).toHaveLength(2);

			// Use cursor to fetch next page — id < 20 returns [10]
			const response3 = await client.matches.$get({
				query: {
					cursor: '20',
					limit: '2',
				},
			});
			const json3 = await response3.json();

			expect(json3).toMatchObject({
				cursor: null,
				data: [
					{
						id: 10,
					},
				],
			});
			expect(json3.data).toHaveLength(1);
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

			expect(json.data).toHaveLength(2);
			expect(json.data?.every((m) => m.status === 'completed')).toBe(true);
		});

		it('should filter by `eventId`', async () => {
			await db.batch([
				db.insert(schema.events).values([
					{
						id: 100,
						title: 'Event A',
						url: '/event/100',
					},
					{
						id: 200,
						title: 'Event B',
						url: '/event/200',
					},
				]),
				db.insert(schema.matches).values([
					createMatch(1, {
						eventId: 100,
					}),
					createMatch(2, {
						eventId: 200,
					}),
					createMatch(3, {
						eventId: 100,
					}),
				]),
			]);

			const response = await client.matches.$get({
				query: {
					eventId: '100',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json.data).toHaveLength(2);
			expect(json.data?.every((m) => m.event?.id === 100)).toBe(true);
		});

		it('should combine `status` and `eventId` filters', async () => {
			await db.batch([
				db.insert(schema.events).values([
					{
						id: 100,
						title: 'Event A',
						url: '/event/100',
					},
					{
						id: 200,
						title: 'Event B',
						url: '/event/200',
					},
				]),
				db.insert(schema.matches).values([
					createMatch(1, {
						status: 'completed',
						eventId: 100,
					}),
					createMatch(2, {
						status: 'live',
						eventId: 100,
					}),
					createMatch(3, {
						status: 'completed',
						eventId: 200,
					}),
				]),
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

			expect(json.data).toHaveLength(1);
			expect(json.data?.[0]).toMatchObject({ id: 1 });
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

			expect(json).toMatchObject({
				cursor: null,
				data: [],
			});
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

			expect(firstPageJson).toMatchObject({
				cursor: 3,
				data: [
					{
						id: 4,
					},
					{
						id: 3,
					},
				],
			});
			expect(firstPageJson.data).toHaveLength(2);

			// Next page with cursor
			const secondPageResponse = await client.matches.$get({
				query: {
					cursor: '3',
					limit: '2',
					status: 'completed',
				},
			});

			expect(secondPageResponse.ok).toBe(true);
			expect(secondPageResponse.status).toBe(200);

			const secondPageJson = await secondPageResponse.json();

			expect(secondPageJson).toMatchObject({
				cursor: null,
				data: [
					{
						id: 1,
					},
				],
			});
			expect(secondPageJson.data).toHaveLength(1);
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

			expect(json).toMatchObject({
				cursor: null,
				data: [],
			});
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

		it('should include inline team and event objects', async () => {
			await db.batch([
				db.insert(schema.teams).values([
					createTeam(10, {
						name: 'Sentinels',
						logo: 'https://example.com/sen.png',
					}),
					createTeam(20, {
						name: 'Fnatic',
						logo: 'https://example.com/fnc.png',
					}),
				]),
				db.insert(schema.events).values([
					{
						id: 100,
						logo: 'https://example.com/masters.png',
						title: 'Masters',
						url: '/event/100',
					},
				]),
				db.insert(schema.matches).values([
					createMatch(1, {
						eventId: 100,
					}),
				]),
				db.insert(schema.matchTeams).values([
					{
						matchId: 1,
						teamId: 10,
						position: 1,
					},
					{
						matchId: 1,
						teamId: 20,
						position: 2,
					},
				]),
			]);

			const response = await client.matches.$get({ query: {} });

			expect(response.ok).toBe(true);

			const json = await response.json();
			const match = json.data?.[0];

			expect(match?.teams?.[0]).toMatchObject({
				id: 10,
				logo: 'https://example.com/sen.png',
				name: 'Sentinels',
				score: null,
			});
			expect(match?.teams?.[1]).toMatchObject({
				id: 20,
				logo: 'https://example.com/fnc.png',
				name: 'Fnatic',
				score: null,
			});
			expect(match?.event).toMatchObject({
				id: 100,
				logo: 'https://example.com/masters.png',
				title: 'Masters',
			});

			// Should not have raw FK fields
			expect(match).not.toHaveProperty('eventId');
		});

		it('should return null for team/event when not set', async () => {
			await db.insert(schema.matches).values([createMatch(1)]);

			const response = await client.matches.$get({ query: {} });
			const json = await response.json();
			const match = json.data?.[0];

			expect(match?.teams?.[0]).toBeNull();
			expect(match?.teams?.[1]).toBeNull();
			expect(match?.event).toBeNull();
		});
	});

	describe('GET /matches/:id', () => {
		beforeEach(async () => {
			await db.batch([
				db.delete(schema.playerMatchMapStats),
				db.delete(schema.matchMapScores),
				db.delete(schema.matchMaps),
				db.delete(schema.matchTeams),
				db.delete(schema.matches),
				db.delete(schema.events),
				db.delete(schema.teams),
				db.delete(schema.players),
			]);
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

			expect(json).toMatchObject({
				data: {
					id: 100,
				},
				error: null,
			});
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

			expect(json).toMatchObject({
				data: null,
				error: {
					message: 'Match not found',
				},
			});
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

		it('should return enriched match detail with maps and player stats', async () => {
			// Batch 1: Base entities + maps (need map ID back)
			const [, , , , , mapRows] = await db.batch([
				db.insert(schema.teams).values([
					createTeam(20, {
						name: 'Fnatic',
					}),
					createTeam(10, {
						name: 'Sentinels',
					}),
				]),
				db.insert(schema.events).values([
					{
						id: 100,
						title: 'Masters',
						url: '/event/100',
					},
				]),
				db.insert(schema.players).values([
					{
						id: 1,
						name: 'TenZ',
					},
					{
						id: 2,
						name: 'Boaster',
					},
				]),
				db.insert(schema.matches).values([
					createMatch(500, {
						bestOf: 3,
						eventId: 100,
					}),
				]),
				db.insert(schema.matchTeams).values([
					{
						matchId: 500,
						teamId: 10,
						position: 1,
						score: 2,
					},
					{
						matchId: 500,
						teamId: 20,
						position: 2,
						score: 1,
					},
				]),
				db
					.insert(schema.matchMaps)
					.values([
						{
							mapName: 'Lotus',
							mapNumber: 1,
							matchId: 500,
						},
					])
					.returning({
						id: schema.matchMaps.id,
					}),
			]);

			const mapId = mapRows[0]?.id as number;

			// Batch 2: Map scores + player stats (depend on map ID)
			await db.batch([
				db.insert(schema.matchMapScores).values([
					{
						attack: 7,
						defense: 6,
						mapId,
						overtime: 0,
						position: 1,
						total: 13,
					},
					{
						attack: 3,
						defense: 6,
						mapId,
						overtime: 0,
						position: 2,
						total: 9,
					},
				]),
				db.insert(schema.playerMatchMapStats).values([
					{
						acs: 256.3,
						adr: 162.5,
						agent: 'Jett',
						assists: 4,
						deaths: 12,
						firstDeaths: 3,
						firstKills: 5,
						hsPercent: 28.5,
						kast: 75.0,
						kills: 22,
						mapId,
						playerId: 1,
						plusMinus: 10,
						teamId: 10,
					},
					{
						acs: 180.0,
						adr: 130.0,
						agent: 'Sova',
						assists: 8,
						deaths: 18,
						firstDeaths: 5,
						firstKills: 2,
						hsPercent: 22.0,
						kast: 65.0,
						kills: 15,
						mapId,
						playerId: 2,
						plusMinus: -3,
						teamId: 20,
					},
				]),
			]);

			const response = await client.matches[':id'].$get({
				param: {
					id: '500',
				},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();
			const data = json.data;

			// Inline team and event objects
			expect(data?.teams?.[0]).toMatchObject({
				id: 10,
				name: 'Sentinels',
				score: 2,
			});
			expect(data?.teams?.[1]).toMatchObject({
				id: 20,
				name: 'Fnatic',
				score: 1,
			});
			expect(data?.event).toMatchObject({
				id: 100,
				title: 'Masters',
			});

			// Maps array
			expect(data?.maps).toHaveLength(1);
			expect(data?.maps?.[0]).toMatchObject({
				name: 'Lotus',
				order: 1,
			});
			expect(data?.maps?.[0]?.teamScores?.[0]?.value).toBe(13);

			// Player stats within map — ordered by ACS desc
			const stats = data?.maps?.[0]?.playerStats;
			expect(stats).toHaveLength(2);
			expect(stats?.[0]).toMatchObject({
				acs: 256.3,
				player: {
					name: 'TenZ',
				},
			});
			expect(stats?.[1]?.player).toMatchObject({
				name: 'Boaster',
			});

			// No raw FK fields
			expect(data).not.toHaveProperty('eventId');
			expect(data?.maps?.[0]).not.toHaveProperty('matchId');
			expect(data?.maps?.[0]).not.toHaveProperty('mapName');
			expect(data?.maps?.[0]).not.toHaveProperty('mapNumber');
			expect(stats?.[0]).not.toHaveProperty('mapId');
			expect(stats?.[0]).not.toHaveProperty('playerId');
		});

		it('should return all expected fields in response data', async () => {
			await db.batch([
				db.insert(schema.teams).values([createTeam(1), createTeam(2)]),
				db.insert(schema.matches).values([
					createMatch(100, {
						bestOf: 3,
						patch: '9.08',
					}),
				]),
				db.insert(schema.matchTeams).values([
					{
						matchId: 100,
						position: 1,
						score: 2,
						teamId: 1,
					},
					{
						matchId: 100,
						position: 2,
						score: 1,
						teamId: 2,
					},
				]),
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
			expect(data).toHaveProperty('event');
			expect(data).toHaveProperty('id');
			expect(data).toHaveProperty('maps');
			expect(data).toHaveProperty('patch');
			expect(data).toHaveProperty('scheduledAt');
			expect(data).toHaveProperty('status');
			expect(data).toHaveProperty('teams');
			expect(data).toHaveProperty('url');
		});
	});

	describe('POST /matches/track', () => {
		it('should return 401 when no Authorization header is provided', async () => {
			const response = await client.matches.track.$post();

			expect(response.ok).toBe(false);
			expect(response.status).toBe(401);
		});

		it('should return 400 when Authorization header is not Bearer', async () => {
			const response = await client.matches.track.$post(
				{},
				{
					headers: {
						Authorization: 'Basic abc123',
					},
				},
			);

			expect(response.ok).toBe(false);
			expect(response.status).toBe(400);
		});

		it('should return 401 when Bearer token is invalid', async () => {
			const response = await client.matches.track.$post(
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

		it('should pass auth with a valid Bearer token', async () => {
			fetchMock.activate();
			fetchMock.disableNetConnect();
			fetchMock
				.get('https://www.vlr.gg')
				.intercept({ path: /.*/ })
				.reply(200, '<html></html>');

			const response = await client.matches.track.$post(
				{},
				{
					headers: {
						Authorization: `Bearer ${env.API_TOKEN}`,
					},
				},
			);

			fetchMock.assertNoPendingInterceptors();
			fetchMock.deactivate();

			// The request passes auth but may fail downstream (parsing empty HTML),
			// so we just verify it's not a 401/403
			expect(response.status).not.toBe(401);
			expect(response.status).not.toBe(403);
		});
	});
});
