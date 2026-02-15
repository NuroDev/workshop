import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { parseMatchDetail } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { and, eq } from 'drizzle-orm';

import { db, schema } from '~/db';

interface ScrapeMatchDetailParams {
	matchId: number;
	slug: string;
}

export class ScrapeMatchDetailWorkflow extends WorkflowEntrypoint<
	Env,
	ScrapeMatchDetailParams
> {
	async run(event: WorkflowEvent<ScrapeMatchDetailParams>, step: WorkflowStep) {
		const start = performance.now();

		const { matchId, slug } = event.payload;

		const html = await step.do('fetch-match-detail', async () => {
			const response = await client[':id'][':slug'].$get({
				param: {
					id: String(matchId),
					slug,
				},
			});
			if (!response.ok) throw new Error(response.statusText);

			return await response.text();
		});

		const matchData = await step.do('parse-match-detail', async () => {
			const result = parseMatchDetail(html, matchId);
			if (result.isErr()) throw new Error(result.error.message);

			return result.value;
		});

		await step.do('upsert-teams', async () => {
			for (const team of [matchData.team1, matchData.team2]) {
				await db
					.insert(schema.teams)
					.values({
						id: team.id,
						logo: team.logo,
						name: team.name,
						updatedAt: new Date(),
						url: team.url,
					})
					.onConflictDoUpdate({
						set: {
							logo: team.logo,
							name: team.name,
							updatedAt: new Date(),
							url: team.url,
						},
						target: schema.teams.id,
					});
			}
		});

		if (matchData.eventId && matchData.eventName) {
			await step.do('upsert-event', async () => {
				await db
					.insert(schema.events)
					.values({
						id: matchData.eventId as number,
						title: matchData.eventName as string,
						updatedAt: new Date(),
						url: matchData.eventUrl ?? `/event/${matchData.eventId}`,
					})
					.onConflictDoUpdate({
						set: {
							title: matchData.eventName as string,
							updatedAt: new Date(),
						},
						target: schema.events.id,
					});
			});
		}

		await step.do('upsert-match', async () => {
			await db
				.insert(schema.matches)
				.values({
					bestOf: matchData.bestOf,
					eventId: matchData.eventId,
					id: matchData.id,
					patch: matchData.patch,
					scheduledAt: matchData.scheduledAt,
					scoreTeam1: matchData.scoreTeam1,
					scoreTeam2: matchData.scoreTeam2,
					status: matchData.status,
					team1Id: matchData.team1.id,
					team2Id: matchData.team2.id,
					updatedAt: new Date(),
					url: matchData.url,
				})
				.onConflictDoUpdate({
					set: {
						bestOf: matchData.bestOf,
						eventId: matchData.eventId,
						patch: matchData.patch,
						scheduledAt: matchData.scheduledAt,
						scoreTeam1: matchData.scoreTeam1,
						scoreTeam2: matchData.scoreTeam2,
						status: matchData.status,
						team1Id: matchData.team1.id,
						team2Id: matchData.team2.id,
						updatedAt: new Date(),
					},
					target: schema.matches.id,
				});
		});

		await step.do('upsert-maps-and-stats', async () => {
			for (const map of matchData.maps) {
				const existingMaps = await db
					.select()
					.from(schema.matchMaps)
					.where(
						and(
							eq(schema.matchMaps.matchId, matchData.id),
							eq(schema.matchMaps.mapNumber, map.mapNumber),
						),
					);

				let mapId: number;
				if (existingMaps.length > 0 && existingMaps[0]) {
					mapId = existingMaps[0].id;
					await db
						.update(schema.matchMaps)
						.set({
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
							updatedAt: new Date(),
						})
						.where(eq(schema.matchMaps.id, mapId));
				} else {
					const inserted = await db
						.insert(schema.matchMaps)
						.values({
							duration: map.duration,
							mapName: map.mapName,
							mapNumber: map.mapNumber,
							matchId: matchData.id,
							scoreTeam1: map.team1Score.total,
							scoreTeam1Atk: map.team1Score.atk,
							scoreTeam1Def: map.team1Score.def,
							scoreTeam1Ot: map.team1Score.ot,
							scoreTeam2: map.team2Score.total,
							scoreTeam2Atk: map.team2Score.atk,
							scoreTeam2Def: map.team2Score.def,
							scoreTeam2Ot: map.team2Score.ot,
						})
						.returning({ id: schema.matchMaps.id });

					if (!inserted[0]) continue;
					mapId = inserted[0].id;
				}

				// Upsert player stats
				for (const stat of map.playerStats) {
					// Ensure player exists
					await db
						.insert(schema.players)
						.values({
							id: stat.playerId,
							name: stat.playerName,
							teamId: stat.teamId,
							updatedAt: new Date(),
							url: stat.playerUrl,
						})
						.onConflictDoUpdate({
							set: {
								name: stat.playerName,
								teamId: stat.teamId,
								updatedAt: new Date(),
								url: stat.playerUrl,
							},
							target: schema.players.id,
						});

					// Upsert player stats
					await db
						.insert(schema.playerMatchMapStats)
						.values({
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
							mapId,
							playerId: stat.playerId,
							plusMinus: stat.plusMinus,
							teamId: stat.teamId,
							updatedAt: new Date(),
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
								updatedAt: new Date(),
							},
							target: [
								schema.playerMatchMapStats.mapId,
								schema.playerMatchMapStats.playerId,
							],
						});
				}
			}
		});

		const end = performance.now();
		console.log(`Completed workflow in ${end - start} milliseconds`);
	}
}
