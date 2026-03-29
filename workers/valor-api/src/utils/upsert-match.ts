import type { Match } from '@valor/workflows';
import { db, schema } from '~/db';

/**
 * Upserts all match-related data (teams, match, maps, players, stats)
 * into D1 using idempotent `onConflictDoUpdate` for every table.
 *
 * @param detail - The match details to upsert
 */
export async function upsertMatchData(detail: Match): Promise<void> {
	console.debug(
		`[upsertMatchData] Upserting match ${detail.id} — status: ${detail.status}, maps: ${detail.maps.length}, teams: ${detail.team1.name} vs ${detail.team2.name}`,
	);
	const now = new Date();

	// 1. Teams
	for (const team of [detail.team1, detail.team2]) {
		await db
			.insert(schema.teams)
			.values({
				createdAt: now,
				id: team.id,
				logo: team.logo,
				name: team.name,
				updatedAt: now,
				url: team.url,
			})
			.onConflictDoUpdate({
				set: {
					logo: team.logo,
					name: team.name,
					updatedAt: now,
					url: team.url,
				},
				target: schema.teams.id,
			});
	}

	// 2. Match (with inline team IDs and scores)
	await db
		.insert(schema.matches)
		.values({
			bestOf: detail.bestOf,
			createdAt: now,
			eventId: detail.eventId,
			id: detail.id,
			patch: detail.patch,
			scheduledAt: detail.scheduledAt,
			scoreTeam1: detail.team1.score,
			scoreTeam2: detail.team2.score,
			status: detail.status,
			team1Id: detail.team1.id,
			team2Id: detail.team2.id,
			updatedAt: now,
			url: detail.url,
		})
		.onConflictDoUpdate({
			set: {
				bestOf: detail.bestOf,
				eventId: detail.eventId,
				patch: detail.patch,
				scheduledAt: detail.scheduledAt,
				scoreTeam1: detail.team1.score,
				scoreTeam2: detail.team2.score,
				status: detail.status,
				team1Id: detail.team1.id,
				team2Id: detail.team2.id,
				updatedAt: now,
			},
			target: schema.matches.id,
		});

	// 3. Maps -> Players -> Stats
	for (const map of detail.maps) {
		const rows = await db
			.insert(schema.matchMaps)
			.values({
				createdAt: now,
				duration: map.duration,
				mapName: map.mapName,
				mapNumber: map.mapNumber,
				matchId: detail.id,
				scoreTeam1: map.team1Score.total,
				scoreTeam1Atk: map.team1Score.atk,
				scoreTeam1Def: map.team1Score.def,
				scoreTeam1Ot: map.team1Score.ot,
				scoreTeam2: map.team2Score.total,
				scoreTeam2Atk: map.team2Score.atk,
				scoreTeam2Def: map.team2Score.def,
				scoreTeam2Ot: map.team2Score.ot,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				set: {
					duration: map.duration,
					mapName: map.mapName,
					scoreTeam1: map.team1Score.total,
					scoreTeam1Atk: map.team1Score.atk,
					scoreTeam1Def: map.team1Score.def,
					scoreTeam1Ot: map.team1Score.ot,
					scoreTeam2: map.team2Score.total,
					scoreTeam2Atk: map.team2Score.atk,
					scoreTeam2Def: map.team2Score.def,
					scoreTeam2Ot: map.team2Score.ot,
					updatedAt: now,
				},
				target: [schema.matchMaps.matchId, schema.matchMaps.mapNumber],
			})
			.returning({
				id: schema.matchMaps.id,
			});

		const mapId = rows[0]?.id as number;

		for (const stat of map.playerStats) {
			// Player
			await db
				.insert(schema.players)
				.values({
					createdAt: now,
					id: stat.playerId,
					name: stat.playerName,
					teamId: stat.teamId,
					updatedAt: now,
					url: stat.playerUrl,
				})
				.onConflictDoUpdate({
					set: {
						name: stat.playerName,
						teamId: stat.teamId,
						updatedAt: now,
						url: stat.playerUrl,
					},
					target: schema.players.id,
				});

			// Player stats
			await db
				.insert(schema.playerMatchMapStats)
				.values({
					acs: stat.acs,
					adr: stat.adr,
					agent: stat.agent,
					assists: stat.assists,
					createdAt: now,
					deaths: stat.deaths,
					firstDeaths: stat.firstDeaths,
					firstKills: stat.firstKills,
					hsPercent: stat.hsPercent,
					kast: stat.kast,
					kills: stat.kills,
					mapId,
					playerId: stat.playerId,
					plusMinus: stat.plusMinus,
					teamId: stat.teamId,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					set: {
						acs: stat.acs,
						adr: stat.adr,
						agent: stat.agent,
						assists: stat.assists,
						deaths: stat.deaths,
						firstDeaths: stat.firstDeaths,
						firstKills: stat.firstKills,
						hsPercent: stat.hsPercent,
						kast: stat.kast,
						kills: stat.kills,
						plusMinus: stat.plusMinus,
						teamId: stat.teamId,
						updatedAt: now,
					},
					target: [
						schema.playerMatchMapStats.mapId,
						schema.playerMatchMapStats.playerId,
					],
				});
		}
	}
}
