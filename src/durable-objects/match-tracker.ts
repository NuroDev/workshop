import {
	type ParsedMatchDetail,
	type ParsedMatchListItem,
	parseMatchDetail,
} from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { Agent, type AgentStaticOptions } from 'agents';
import { and, eq } from 'drizzle-orm';

import { db, schema } from '~/db';

const MAX_FAILURES = 100;
const POLL_INTERVAL_SECONDS = 30;
const STALENESS_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Payload passed to scheduled polling callbacks.
 */
interface PollPayload {
	matchId: number;
	slug: string;
}

/**
 * State persisted by the MatchTracker agent.
 */
interface MatchTrackerState extends PollPayload {
	failureCount: number;
	scheduledAt: number | null;
}

/**
 * MatchTracker is a Durable Object agent that polls VLR.gg for live match
 * updates and upserts the data to D1.
 *
 * Uses the `agents` package for scheduling with built-in:
 * - Interval-based polling with overlap prevention
 * - Exponential backoff retry on failures
 * - Schedule management (list, cancel)
 */
export class MatchTracker extends Agent<Env, MatchTrackerState> {
	/**
	 * Default state for new instances.
	 */
	initialState: MatchTrackerState = {
		failureCount: 0,
		// TODO: Should these be nullable?
		matchId: 0,
		scheduledAt: null,
		// TODO: Should these be nullable?
		slug: '',
	};

	static options = {
		hibernate: true,
		retry: {
			baseDelayMs: 30_000, // Start at 30s
			maxAttempts: MAX_FAILURES,
			maxDelayMs: 15 * 60 * 1000, // Cap at 15 minutes
		},
	} satisfies AgentStaticOptions;

	/**
	 * Entry point called by the cron handler to begin tracking a match.
	 * Idempotent - if already tracking (has active schedules), no-ops.
	 *
	 * - `live`: Starts interval polling immediately (every 30s)
	 * - `upcoming`: Schedules a one-time task at the match start time, which then kicks off interval polling
	 *
	 * @param match - The parsed match data from the match list
	 */
	public async startTracking(match: ParsedMatchListItem): Promise<void> {
		// Check if we're already tracking this match
		const existingSchedules = this.getSchedules();
		if (existingSchedules.length > 0) {
			console.log(`[${match.id}] Already tracking, skipping`);
			return;
		}

		const payload = {
			matchId: match.id,
			slug: match.slug,
		} satisfies PollPayload;

		if (match.status === 'live') {
			// Live match - start polling immediately with 30s interval
			this.setState({
				failureCount: 0,
				matchId: match.id,
				scheduledAt: null,
				slug: match.slug,
			});

			console.log(`[${match.id}] Live match, starting 30s interval polling`);
			await this.scheduleEvery(POLL_INTERVAL_SECONDS, 'pollMatch', payload);
			return;
		}

		// Upcoming match - fetch the scheduled start time
		const scheduledAt = await this.fetchScheduledAt(match);

		this.setState({
			failureCount: 0,
			matchId: match.id,
			scheduledAt,
			slug: match.slug,
		});

		if (scheduledAt) {
			const now = Date.now();
			const startTime = new Date(Math.max(scheduledAt, now));
			const delaySeconds = Math.max(0, Math.round((scheduledAt - now) / 1000));

			console.log(
				`[${match.id}] Upcoming match, scheduling start in ${delaySeconds}s at ${startTime.toISOString()}`,
			);

			// Schedule a one-time task to start polling at match time
			await this.schedule(startTime, 'startPolling', payload);
			return;
		}

		// No scheduled time found - start polling after a short delay
		console.log(
			`[${match.id}] Upcoming match, no \`scheduledAt\` found, starting polling in ${POLL_INTERVAL_SECONDS}s`,
		);
		await this.schedule(POLL_INTERVAL_SECONDS, 'startPolling', payload);
	}

	// TODO: Add @param docs here
	/**
	 * Callback triggered when an upcoming match reaches its start time.
	 * Kicks off interval-based polling.
	 */
	async startPolling(payload: PollPayload): Promise<void> {
		console.log(
			`[${payload.matchId}] Match time reached, starting 30s interval polling`,
		);
		await this.scheduleEvery(POLL_INTERVAL_SECONDS, 'pollMatch', payload);
	}

	// TODO: Add @param docs here
	/**
	 * Main polling callback. Fetches match detail from VLR.gg, parses it,
	 * and upserts to D1.
	 *
	 * - On success: resets failure count, continues polling
	 * - On 404: cleans up immediately (match removed)
	 * - On other errors: increments failure count (retry handled by agents framework)
	 * - On completion: cancels polling and destroys the agent
	 * - On staleness (24h+ past scheduled time): cleans up
	 */
	async pollMatch(payload: PollPayload): Promise<void> {
		const { matchId, slug } = payload;
		const { failureCount, scheduledAt } = this.state;

		try {
			const response = await client[':id'][':slug'].$get({
				param: {
					id: String(matchId),
					slug,
				},
			});

			// Match page not found - clean up
			if (response.status === 404) {
				await this.cleanup(`match page not found (404)`);
				return;
			}

			if (!response.ok) {
				console.error(
					`[${matchId}] Failed to fetch match detail: ${response.status} ${response.statusText}`,
				);
				await this.handleFailure();
				return;
			}

			const html = await response.text();
			const result = parseMatchDetail(html, matchId);

			if (result.isErr()) {
				console.error(
					`[${matchId}] Failed to parse match detail: ${result.error.message}`,
				);
				await this.handleFailure();
				return;
			}

			const matchData = result.value;

			// Check for stale matches (24h+ past scheduled time and still not completed)
			if (
				scheduledAt &&
				matchData.status !== 'completed' &&
				Date.now() - scheduledAt > STALENESS_THRESHOLD_MS
			) {
				await this.cleanup(
					`match stale (24h+ past scheduled time, status: ${matchData.status})`,
				);
				return;
			}

			// Upsert all match data to D1
			await this.upsertMatchData(matchData);

			// Match completed - final cleanup
			if (matchData.status === 'completed') {
				await this.cleanup('match completed');
				return;
			}

			// Success - reset failure count if it was elevated
			if (failureCount > 0) {
				this.setState({ ...this.state, failureCount: 0 });
			}
		} catch (error) {
			console.error(
				`[${matchId}] Poll error:`,
				error instanceof Error ? error.message : error,
			);
			await this.handleFailure();
		}
	}

	/**
	 * Handles a polling failure by incrementing the failure count.
	 *
	 * If max failures reached, cleans up. Otherwise, the agents framework
	 * handles retry scheduling automatically.
	 */
	private async handleFailure(): Promise<void> {
		const newFailureCount = this.state.failureCount + 1;

		if (newFailureCount >= MAX_FAILURES) {
			await this.cleanup(
				`max retries exceeded (${MAX_FAILURES} consecutive failures)`,
			);
			return;
		}

		console.log(`[${this.state.matchId}] Failure ${newFailureCount}/${MAX_FAILURES}`);

		this.setState({
			...this.state,
			failureCount: newFailureCount,
		});
	}

	// TODO: Add @param docs here
	/**
	 * Cleans up the agent: Cancels all schedules and destroys the Durable Object.
	 */
	private async cleanup(reason: string): Promise<void> {
		console.log(`[${this.state.matchId}] Cleaning up: ${reason}`);

		// Cancel all active schedules
		const schedules = this.getSchedules();
		for (const schedule of schedules) {
			await this.cancelSchedule(schedule.id);
		}

		// Destroy the agent (clears all storage)
		await this.destroy();
	}

	/**
	 * Fetches the match detail page to extract the scheduled start time.
	 *
	 * @param match - The parsed match data
	 *
	 * @returns The scheduled start time as a Unix timestamp (ms), or null if unavailable.
	 */
	private async fetchScheduledAt(match: ParsedMatchListItem): Promise<number | null> {
		try {
			const response = await client[':id'][':slug'].$get({
				param: {
					id: String(match.id),
					slug: match.slug,
				},
			});
			if (!response.ok) return null;

			const html = await response.text();
			const result = parseMatchDetail(html, match.id);
			if (result.isErr()) return null;

			const { scheduledAt } = result.value;
			if (!scheduledAt) return null;

			return new Date(scheduledAt).getTime();
		} catch {
			return null;
		}
	}

	/**
	 * Upserts all parsed match data to D1: teams, match, maps,
	 * and per-player stats. All writes use onConflictDoUpdate for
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

		// Upsert match
		await db
			.insert(schema.matches)
			.values({
				bestOf: matchData.bestOf,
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
