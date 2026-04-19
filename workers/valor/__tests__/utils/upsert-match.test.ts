import type { Match } from '@valor/workflows';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, schema } from '~/db';
import { upsertMatchData } from '~/utils/upsert-match';

function createDetail(overrides: Partial<Match> = {}): Match {
	return {
		bestOf: 3,
		id: 500,
		maps: [],
		status: 'live',
		team1: {
			id: 10,
			logo: 'https://x.com/a.png',
			name: 'Team A',
			score: 0,
			url: '/team/10',
		},
		team2: {
			id: 20,
			logo: 'https://x.com/b.png',
			name: 'Team B',
			score: 0,
			url: '/team/20',
		},
		url: '/match/500',
		...overrides,
	};
}

describe('upsertMatchData', () => {
	beforeEach(async () => {
		await db.batch([
			db.delete(schema.playerMatchMapStats),
			db.delete(schema.matchMaps),
			db.delete(schema.matches),
			db.delete(schema.players),
			db.delete(schema.events),
			db.delete(schema.teams),
		]);
	});

	it('inserts teams, match, and no maps when maps list is empty', async () => {
		await upsertMatchData(createDetail());

		const teams = await db.select().from(schema.teams).all();
		expect(teams).toHaveLength(2);

		const matches = await db.select().from(schema.matches).all();
		expect(matches).toHaveLength(1);
		expect(matches[0]).toMatchObject({ id: 500, status: 'live' });
	});

	it('is idempotent — re-upserting updates without duplicating', async () => {
		await upsertMatchData(createDetail({ status: 'live' }));
		await upsertMatchData(
			createDetail({
				status: 'completed',
				team1: {
					id: 10,
					logo: 'https://x.com/a.png',
					name: 'Team A',
					score: 2,
					url: '/team/10',
				},
				team2: {
					id: 20,
					logo: 'https://x.com/b.png',
					name: 'Team B',
					score: 1,
					url: '/team/20',
				},
			}),
		);

		const matches = await db.select().from(schema.matches).all();
		expect(matches).toHaveLength(1);
		expect(matches[0]).toMatchObject({
			id: 500,
			scoreTeam1: 2,
			scoreTeam2: 1,
			status: 'completed',
		});

		const teams = await db.select().from(schema.teams).all();
		expect(teams).toHaveLength(2);
	});

	it('inserts maps, players, and player stats', async () => {
		await upsertMatchData(
			createDetail({
				maps: [
					{
						duration: 2400,
						mapName: 'Lotus',
						mapNumber: 1,
						playerStats: [
							{
								acs: 250,
								adr: 160,
								agent: 'Jett',
								assists: 3,
								deaths: 10,
								firstDeaths: 2,
								firstKills: 5,
								hsPercent: 30,
								kast: 80,
								kills: 20,
								playerId: 100,
								playerName: 'TenZ',
								playerUrl: '/player/100/tenz',
								plusMinus: 10,
								teamId: 10,
							},
						],
						team1Score: { atk: 7, def: 6, ot: 0, total: 13 },
						team2Score: { atk: 3, def: 6, ot: 0, total: 9 },
					},
				],
			}),
		);

		const maps = await db.select().from(schema.matchMaps).all();
		expect(maps).toHaveLength(1);
		expect(maps[0]).toMatchObject({
			mapName: 'Lotus',
			scoreTeam1: 13,
			scoreTeam2: 9,
		});

		const players = await db.select().from(schema.players).all();
		expect(players).toHaveLength(1);
		expect(players[0]).toMatchObject({ id: 100, name: 'TenZ' });

		const stats = await db.select().from(schema.playerMatchMapStats).all();
		expect(stats).toHaveLength(1);
		expect(stats[0]).toMatchObject({ acs: 250, agent: 'Jett', kills: 20 });
	});
});
