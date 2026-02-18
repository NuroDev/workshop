import { DurableObject } from 'cloudflare:workers';
import { type ParsedMatchDetail, parseMatchDetail } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { and, eq } from 'drizzle-orm';

import { db, schema } from '~/db';

const POLL_INTERVAL = 30_000;

export class MatchTracker extends DurableObject<Env> {
	/**
	 * Alarm handler that runs the polling loop. Each invocation fetches
	 * the match detail from VLR.gg, parses it, and upserts all data to D1.
	 *
	 * - If the match is still live, schedules the next alarm in 30s.
	 * - If the match is completed, does a final upsert and cleans up storage.
	 * - On error, retries in 30s.
	 */
	async alarm(): Promise<void> {
		const matchId = await this.ctx.storage.get<number>('matchId');
		const slug = await this.ctx.storage.get<string>('slug');
		if (!matchId || !slug) return;

		try {
			const response = await client[':id'][':slug'].$get({
				param: {
					id: String(matchId),
					slug,
				},
			});
			if (!response.ok) {
				console.error(
					`[${matchId}] Failed to fetch match detail: ${response.statusText}`,
				);
				// TODO: Add exponential backoff to avoid hammering VLR if it's actually offline
				await this.ctx.storage.setAlarm(Date.now() + POLL_INTERVAL);
				return;
			}

			const html = await response.text();
			const result = parseMatchDetail(html, matchId);
			if (result.isErr()) {
				console.error(
					`[${matchId}] Failed to parse match detail: ${result.error.message}`,
				);
				await this.ctx.storage.setAlarm(Date.now() + POLL_INTERVAL);
				return;
			}

			const matchData = result.value;
			await this.upsertMatchData(matchData);

			if (matchData.status === 'completed') {
				console.log(`[${matchId}] Match completed, cleaning up`);
				await this.ctx.storage.deleteAll();
				return;
			}

			await this.ctx.storage.setAlarm(Date.now() + POLL_INTERVAL);
		} catch (error) {
			console.error(
				`[${matchId}] Alarm error:`,
				error instanceof Error ? error.message : error,
			);
			await this.ctx.storage.setAlarm(Date.now() + POLL_INTERVAL);
		}
	}

	/**
	 * Fetches the match detail page to extract the scheduled start time.
	 *
	 * @param matchId - The VLR.gg match ID.
	 * @param slug - The URL slug for the match.
	 *
	 * @returns The scheduled start time as a Unix timestamp (ms), or `null` if unavailable.
	 */
	private async getScheduledAt(matchId: number, slug: string): Promise<number | null> {
		try {
			const response = await client[':id'][':slug'].$get({
				param: {
					id: String(matchId),
					slug,
				},
			});
			if (!response.ok) return null;

			const html = await response.text();
			const result = parseMatchDetail(html, matchId);
			if (result.isErr()) return null;

			const { scheduledAt } = result.value;
			if (!scheduledAt) return null;

			return new Date(scheduledAt).getTime();
		} catch {
			return null;
		}
	}

	/**
	 * Entry point called by the cron handler to begin tracking a match.
	 * Idempotent — if the DO already has an alarm set, it no-ops.
	 *
	 * - Live matches: starts polling immediately (alarm set to now).
	 * - Upcoming matches: fetches the match detail to get `scheduledAt`,
	 *   then sleeps until that time. Falls back to polling in 30s if
	 *   the scheduled time can't be determined.
	 *
	 * @param matchId - The VLR.gg match ID.
	 * @param slug - The URL slug for the match.
	 * @param isLive - Whether the match is currently live (vs upcoming).
	 */
	public async schedule(matchId: number, slug: string, isLive: boolean): Promise<void> {
		const existingAlarm = await this.ctx.storage.getAlarm();
		if (existingAlarm) {
			console.log(`[${matchId}] Already tracking, skipping schedule`);
			return;
		}

		await this.ctx.storage.put({
			matchId,
			slug,
		});

		if (isLive) {
			console.log(`[${matchId}] Live match, starting poll immediately`);
			await this.ctx.storage.setAlarm(Date.now());
			return;
		}

		const scheduledAt = await this.getScheduledAt(matchId, slug);
		if (scheduledAt) {
			const alarmTime = Math.max(scheduledAt, Date.now());
			const delayMs = alarmTime - Date.now();
			console.log(
				`[${matchId}] Upcoming match, sleeping ${Math.round(delayMs / 1000)}s until ${new Date(alarmTime).toISOString()}`,
			);
			await this.ctx.storage.setAlarm(alarmTime);
			return;
		}

		console.log(
			`[${matchId}] Upcoming match, no \`scheduledAt\` found, polling in ${POLL_INTERVAL / 1000}s`,
		);
		await this.ctx.storage.setAlarm(Date.now() + POLL_INTERVAL);
	}

	/**
	 * Upserts all parsed match data to D1: teams, event, match, maps,
	 * and per-player stats. All writes use `onConflictDoUpdate` for
	 * idempotent upserts.
	 *
	 * @param matchData - The parsed data about an individual match
	 */
	private async upsertMatchData(matchData: ParsedMatchDetail): Promise<void> {
		// Upsert teams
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

		// Upsert event
		if (matchData.eventId && matchData.eventName) {
			await db
				.insert(schema.events)
				.values({
					id: matchData.eventId,
					title: matchData.eventName,
					updatedAt: new Date(),
					url: matchData.eventUrl ?? `/event/${matchData.eventId}`,
				})
				.onConflictDoUpdate({
					set: {
						title: matchData.eventName,
						updatedAt: new Date(),
					},
					target: schema.events.id,
				});
		}

		// Upsert match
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

		// Upsert maps & player stats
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

			for (const stat of map.playerStats) {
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
	}
}
