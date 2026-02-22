import type { MatchStatus } from '@valor/database/enums';
import type { ParsedMatchDetail, ParsedMatchListItem } from '@valor/scraper';
import { parseMatchDetail } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { Agent, callable, getAgentByName } from 'agents';
import { drizzle } from 'drizzle-orm/d1';
import { TRACKER_MANAGER_INSTANCE_NAME } from '~/constants';

import { schema } from '~/db';

const MATCH_START_RETRY_SECONDS = 300; // 5 minutes
const MAX_LIFETIME_MS = 6 * 60 * 60 * 1_000; // 6 hours
const SCRAPE_INTERVAL_SECONDS = 30;

interface MatchTrackerState {
	consecutiveFailures: number;
	createdAt: number;
	matchId: number;
	scheduledAt: string | undefined;
	slug: string;
	status: MatchStatus;
}

export class MatchTracker extends Agent<Env, MatchTrackerState> {
	private db = drizzle(this.env.DB, { schema: schema });

	initialState: MatchTrackerState = {
		consecutiveFailures: 0,
		createdAt: 0,
		matchId: 0,
		scheduledAt: undefined,
		slug: '',
		status: 'upcoming',
	};

	private async cleanup(): Promise<void> {
		const schedules = this.getSchedules();

		console.log(this.logPrefix, 'Cleaning up', {
			schedulesRemoved: schedules.length,
			status: this.state.status,
		});

		for (const schedule of schedules) {
			await this.cancelSchedule(schedule.id);
		}

		await this.destroy();
	}

	private async reportToManager(): Promise<void> {
		const manager = await getAgentByName(
			this.env.TRACKER_MANAGER,
			TRACKER_MANAGER_INSTANCE_NAME,
		);
		this.ctx.waitUntil(manager.reportStatus(this.state.matchId, this.state.status));
	}

	private get logPrefix() {
		return `[match-tracker:${this.state.matchId}]`;
	}

	public async onMatchStart(): Promise<void> {
		console.log(this.logPrefix, 'onMatchStart fired');
		await this.scrapeMatch();

		if (this.state.status === 'live') {
			const hasInterval = this.getSchedules().some((s) => s.type === 'interval');
			if (!hasInterval) {
				console.log(this.logPrefix, 'Match is live, starting scrape interval', {
					intervalSeconds: SCRAPE_INTERVAL_SECONDS,
				});
				await this.scheduleEvery(SCRAPE_INTERVAL_SECONDS, 'scrapeMatch');
			}
			return;
		}

		if (this.state.status === 'upcoming') {
			console.log(this.logPrefix, 'Match still upcoming, retrying', {
				retrySeconds: MATCH_START_RETRY_SECONDS,
			});
			await this.schedule(MATCH_START_RETRY_SECONDS, 'onMatchStart');
		}
	}

	public async scrapeMatch(): Promise<void> {
		const { createdAt, matchId, slug } = this.state;

		// 12-hour max lifetime safety net
		if (createdAt > 0 && Date.now() - createdAt > MAX_LIFETIME_MS) {
			console.warn(this.logPrefix, 'Exceeded 6-hour lifetime, cleaning up', {
				createdAt: new Date(createdAt).toISOString(),
			});
			await this.cleanup();
			return;
		}

		console.debug(this.logPrefix, 'Scraping match detail');

		let detail: ParsedMatchDetail;
		try {
			detail = await this.retry(
				async () => {
					const response = await client[':id'][':slug'].$get({
						param: {
							id: String(matchId),
							slug,
						},
					});
					const html = await response.text();
					const result = parseMatchDetail(html, matchId, slug);
					if (result.isErr()) throw result.error;
					return result.value;
				},
				{
					baseDelayMs: 1_000,
					maxAttempts: 3,
					maxDelayMs: 5_000,
				},
			);
		} catch (error) {
			const failures = this.state.consecutiveFailures + 1;
			this.setState({ ...this.state, consecutiveFailures: failures });
			console.warn(this.logPrefix, 'Scrape failed', {
				consecutiveFailures: failures,
				error: error instanceof Error ? error.message : String(error),
			});
			return;
		}

		// Capture previous status before updating
		const previousStatus = this.state.status;

		// Reset failures on success
		this.setState({
			...this.state,
			consecutiveFailures: 0,
			scheduledAt: detail.scheduledAt ?? this.state.scheduledAt,
			status: detail.status,
		});

		if (previousStatus !== detail.status) {
			console.log(this.logPrefix, 'Status transition', {
				from: previousStatus,
				to: detail.status,
			});
		}

		console.debug(this.logPrefix, 'Upserting match data', {
			maps: detail.maps.length,
			status: detail.status,
			teams: detail.teams.map((t) => t.name),
		});

		await this.upsertMatchData(detail);
		await this.reportToManager();

		if (detail.status === 'completed') {
			console.log(this.logPrefix, 'Match completed');
			await this.cleanup();
			return;
		}

		// Transition from upcoming -> live
		if (detail.status === 'live' && previousStatus !== 'live') {
			console.log(this.logPrefix, 'Transitioning to live, setting up interval');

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
	public async stopTracking(): Promise<void> {
		console.log(this.logPrefix, 'Stopping tracking & cleaning up agent');
		await this.cleanup();
	}

	@callable()
	public async startTracking(match: ParsedMatchListItem): Promise<void> {
		const isFirstCall = this.state.matchId === 0;

		console.log(this.logPrefix, 'Starting to track match', {
			isFirstCall,
			slug: match.slug,
			status: match.status,
		});

		this.setState({
			...this.state,
			createdAt: isFirstCall ? Date.now() : this.state.createdAt,
			matchId: match.id,
			slug: match.slug,
			status: match.status,
		});

		const existingSchedules = this.getSchedules();

		if (match.status === 'completed') {
			console.log(this.logPrefix, 'Match already completed, cleaning up');
			await this.cleanup();
			return;
		}

		if (match.status === 'live') {
			const hasInterval = existingSchedules.some((s) => s.type === 'interval');
			if (hasInterval) {
				console.debug(
					this.logPrefix,
					'Live match already has interval, skipping',
				);
				return;
			}

			console.log(
				this.logPrefix,
				'Live match, starting immediate scrape + interval',
			);
			await this.scrapeMatch();
			await this.scheduleEvery(SCRAPE_INTERVAL_SECONDS, 'scrapeMatch');
			return;
		}

		// Upcoming — Scrape once for detail data, then schedule start
		console.log(this.logPrefix, 'Upcoming match, performing initial scrape');
		await this.scrapeMatch();

		const { scheduledAt } = this.state;
		if (scheduledAt) {
			const startTime = new Date(scheduledAt);
			if (startTime.getTime() > Date.now()) {
				const hasScheduledStart = existingSchedules.some(
					(s) => s.type === 'scheduled' && s.callback === 'onMatchStart',
				);
				if (hasScheduledStart) {
					console.debug(this.logPrefix, 'Start already scheduled, skipping');
					return;
				}

				console.log(this.logPrefix, 'Scheduling onMatchStart', { scheduledAt });
				await this.schedule(startTime, 'onMatchStart');
				return;
			}
		}

		// `scheduledAt` is in the past or missing — treat as live
		console.log(this.logPrefix, 'scheduledAt in past or missing, treating as live');
		const hasInterval = existingSchedules.some((s) => s.type === 'interval');
		if (!hasInterval) {
			await this.scheduleEvery(SCRAPE_INTERVAL_SECONDS, 'scrapeMatch');
		}
	}

	private async upsertMatchData(detail: ParsedMatchDetail): Promise<void> {
		const now = new Date();

		// 1. Teams
		for (const team of detail.teams) {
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
		const [teamA, teamB] = detail.teams;
		for (const [idx, team] of [teamA, teamB].entries()) {
			await this.db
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
			const rows = await this.db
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
			const [scoreA, scoreB] = map.teamScores;
			for (const [idx, score] of [scoreA, scoreB].entries()) {
				await this.db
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
						target: [
							schema.matchMapScores.mapId,
							schema.matchMapScores.position,
						],
					});
			}

			for (const stat of map.playerStats) {
				// Player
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

				// Player stats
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
