import type { MatchStatus } from '@valor/database/enums';
import type { ParsedMatchDetail, ParsedMatchListItem } from '@valor/scraper';

import { parseMatchDetail } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { Agent, callable } from 'agents';
import { drizzle } from 'drizzle-orm/d1';
import { schema } from '~/db';

const MATCH_START_RETRY_SECONDS = 300; // 5 minutes
const MAX_LIFETIME_MS = 12 * 60 * 60 * 1_000; // 12 hours
const SCRAPE_INTERVAL_SECONDS = 30;

interface VlrMatchTrackerState {
	consecutiveFailures: number;
	createdAt: number;
	matchId: number;
	scheduledAt: string | undefined;
	slug: string;
	status: MatchStatus;
}

export class VlrMatchTracker extends Agent<Env, VlrMatchTrackerState> {
	private db = drizzle(this.env.DB, { schema: schema });

	initialState: VlrMatchTrackerState = {
		consecutiveFailures: 0,
		createdAt: 0,
		matchId: 0,
		scheduledAt: undefined,
		slug: '',
		status: 'upcoming',
	};

	private async cleanup(): Promise<void> {
		const schedules = this.getSchedules();
		for (const schedule of schedules) {
			await this.cancelSchedule(schedule.id);
		}

		await this.destroy();
	}

	public async onMatchStart(): Promise<void> {
		await this.scrapeMatch();

		if (this.state.status === 'live') {
			const hasInterval = this.getSchedules().some((s) => s.type === 'interval');
			if (!hasInterval) {
				await this.scheduleEvery(SCRAPE_INTERVAL_SECONDS, 'scrapeMatch');
			}
		} else if (this.state.status === 'upcoming') {
			// Match delayed — retry in 5 minutes
			await this.schedule(MATCH_START_RETRY_SECONDS, 'onMatchStart');
		}
	}

	public async scrapeMatch(): Promise<void> {
		const { createdAt, matchId, slug } = this.state;

		// 12-hour max lifetime safety net
		if (createdAt > 0 && Date.now() - createdAt > MAX_LIFETIME_MS) {
			console.warn(
				`VlrMatchTracker[${matchId}]: exceeded 12-hour lifetime, cleaning up`,
			);
			await this.cleanup();
			return;
		}

		const detail = await this.retry(
			async () => {
				const response = await client[':id'][':slug'].$get({
					param: {
						id: String(matchId),
						slug,
					},
				});
				const html = await response.text();
				const result = parseMatchDetail(html, matchId);
				if (result.isErr()) throw result.error;
				return result.value;
			},
			{
				baseDelayMs: 1_000,
				maxAttempts: 3,
				maxDelayMs: 5_000,
			},
		);

		// Capture previous status before updating
		const previousStatus = this.state.status;

		// Reset failures on success
		this.setState({
			...this.state,
			consecutiveFailures: 0,
			scheduledAt: detail.scheduledAt ?? this.state.scheduledAt,
			status: detail.status,
		});

		await this.upsertMatchData(detail);

		if (detail.status === 'completed') {
			await this.cleanup();
			return;
		}

		// Transition from upcoming -> live
		if (detail.status === 'live' && previousStatus !== 'live') {
			// Cancel any one-time start schedules
			for (const s of this.getSchedules()) {
				if (s.type === 'scheduled' && s.callback === 'onMatchStart') {
					await this.cancelSchedule(s.id);
				}
			}

			const hasInterval = this.getSchedules().some(
				(schedule) => schedule.type === 'interval',
			);
			if (!hasInterval) {
				await this.scheduleEvery(SCRAPE_INTERVAL_SECONDS, 'scrapeMatch');
			}
		}
	}

	@callable()
	public async startTracking(match: ParsedMatchListItem): Promise<void> {
		const isFirstCall = this.state.matchId === 0;

		this.setState({
			...this.state,
			createdAt: isFirstCall ? Date.now() : this.state.createdAt,
			matchId: match.id,
			slug: match.slug,
			status: match.status,
		});

		const existingSchedules = this.getSchedules();

		if (match.status === 'completed') {
			await this.cleanup();
			return;
		}

		if (match.status === 'live') {
			const hasInterval = existingSchedules.some((s) => s.type === 'interval');
			if (!hasInterval) {
				await this.scrapeMatch();
				await this.scheduleEvery(SCRAPE_INTERVAL_SECONDS, 'scrapeMatch');
			}
			return;
		}

		// Upcoming — Scrape once for detail data, then schedule start
		await this.scrapeMatch();

		const { scheduledAt } = this.state;
		if (scheduledAt) {
			const startTime = new Date(scheduledAt);
			if (startTime.getTime() > Date.now()) {
				const hasScheduledStart = existingSchedules.some(
					(s) => s.type === 'scheduled' && s.callback === 'onMatchStart',
				);
				if (hasScheduledStart) return;

				await this.schedule(startTime, 'onMatchStart');
			}
		}

		// `scheduledAt` is in the past or missing — treat as live
		const hasInterval = existingSchedules.some((s) => s.type === 'interval');
		if (!hasInterval) {
			await this.scheduleEvery(SCRAPE_INTERVAL_SECONDS, 'scrapeMatch');
		}
	}

	private async upsertMatchData(detail: ParsedMatchDetail): Promise<void> {
		const now = new Date();

		// 1. Teams
		for (const team of [detail.team1, detail.team2]) {
			await this.db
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
		await this.db
			.insert(schema.matches)
			.values({
				bestOf: detail.bestOf,
				createdAt: now,
				id: detail.id,
				patch: detail.patch,
				scheduledAt: detail.scheduledAt,
				scoreTeam1: detail.scoreTeam1,
				scoreTeam2: detail.scoreTeam2,
				status: detail.status,
				team1Id: detail.team1.id,
				team2Id: detail.team2.id,
				updatedAt: now,
				url: detail.url,
			})
			.onConflictDoUpdate({
				set: {
					bestOf: detail.bestOf,
					patch: detail.patch,
					scheduledAt: detail.scheduledAt,
					scoreTeam1: detail.scoreTeam1,
					scoreTeam2: detail.scoreTeam2,
					status: detail.status,
					team1Id: detail.team1.id,
					team2Id: detail.team2.id,
					updatedAt: now,
				},
				target: schema.matches.id,
			});

		// 3. Maps -> Players -> Stats
		for (const map of detail.maps) {
			const rows = await this.db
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
				// 4. Player
				await this.db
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

				// 5. Player stats
				await this.db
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
}
