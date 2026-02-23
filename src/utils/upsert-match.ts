import type { ParsedMatch } from '@valor/scraper/types';
import { db, schema } from '~/db';

/**
 * Upserts all match-related data (teams, match, match_teams, maps, scores, players, stats)
 * into D1 using idempotent `onConflictDoUpdate` for every table.
 *
 * @param detail - The match details to upsert
 */
export async function upsertMatchData(detail: ParsedMatch): Promise<void> {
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

	// 2. Match
	await db
		.insert(schema.matches)
		.values({
			bestOf: detail.bestOf,
			createdAt: now,
			id: detail.id,
			patch: detail.patch,
			scheduledAt: detail.scheduledAt,
			status: detail.status,
			updatedAt: now,
			url: detail.url,
		})
		.onConflictDoUpdate({
			set: {
				bestOf: detail.bestOf,
				patch: detail.patch,
				scheduledAt: detail.scheduledAt,
				status: detail.status,
				updatedAt: now,
			},
			target: schema.matches.id,
		});

	// 3. Match teams (join table)
	for (const [idx, team] of [detail.team1, detail.team2].entries()) {
		await db
			.insert(schema.matchTeams)
			.values({
				createdAt: now,
				matchId: detail.id,
				position: idx + 1,
				score: team.score,
				teamId: team.id,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				set: {
					score: team.score,
					teamId: team.id,
					updatedAt: now,
				},
				target: [schema.matchTeams.matchId, schema.matchTeams.position],
			});
	}

	// 4. Maps -> Map scores -> Players -> Stats
	for (const map of detail.maps) {
		const rows = await db
			.insert(schema.matchMaps)
			.values({
				createdAt: now,
				duration: map.duration,
				mapName: map.mapName,
				mapNumber: map.mapNumber,
				matchId: detail.id,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				set: {
					duration: map.duration,
					mapName: map.mapName,
					updatedAt: now,
				},
				target: [schema.matchMaps.matchId, schema.matchMaps.mapNumber],
			})
			.returning({
				id: schema.matchMaps.id,
			});

		const mapId = rows[0]?.id as number;

		// Map scores (join table)
		for (const [idx, score] of [map.team1Score, map.team2Score].entries()) {
			await db
				.insert(schema.matchMapScores)
				.values({
					attack: score.atk,
					createdAt: now,
					defense: score.def,
					mapId,
					overtime: score.ot,
					position: idx + 1,
					total: score.total,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					set: {
						attack: score.atk,
						defense: score.def,
						overtime: score.ot,
						total: score.total,
						updatedAt: now,
					},
					target: [schema.matchMapScores.mapId, schema.matchMapScores.position],
				});
		}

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
