import { parseMatch } from '@valor/parser';
import { ParsedMatch as Match } from '@valor/parser/types';
import { client as vlr } from '@valor/vlr-client';
import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';
import { DEFAULT_MATCH_TRACKER_CONFIG } from '~/constants';
import {
	MapChangeContext,
	MatchTrackerConfig,
	MatchTrackerContext,
	MatchTrackerResult,
} from '~/types';
import { handleUpcomingMatch, isMatchStale } from '~/utils';

interface MatchTrackerEntrypointParams {
	matchId: number;
}

export abstract class MatchTrackerEntrypoint<
	Env = Cloudflare.Env,
> extends WorkflowEntrypoint<Env, MatchTrackerEntrypointParams> {
	public config: Partial<MatchTrackerConfig> = {};
	public matchId: number | null = null;

	/**
	 * Fetches and parses a match detail page from VLR.gg.
	 *
	 * Throws on fetch or parse failure (workflow step retries handle errors).
	 */
	private async _fetchMatchData(matchId: number): Promise<Match> {
		console.debug(`${this._tag} Fetching match data: ${matchId}`);

		const response = await vlr[':id'].$get({
			param: {
				id: String(matchId),
			},
		});
		if (!response.ok) {
			throw new Error(
				`VLR.gg API error: ${response.status} ${response.statusText}`,
			);
		}

		const html = await response.text();

		console.debug(`${this._tag} Received ${html.length} bytes for match ${matchId}`);

		const result = parseMatch(html, matchId);
		if (result.isErr()) throw result.error;

		return result.value;
	}

	/**
	 * TODO: Add documentation
	 */
	private get _fullConfig(): MatchTrackerConfig {
		return Object.assign({}, DEFAULT_MATCH_TRACKER_CONFIG, this.config);
	}

	/**
	 * TODO: Add documentation
	 */
	private get _maxPollIterations(): number {
		return (this._fullConfig.maxLifetime * 60 * 60) / this._fullConfig.pollInterval;
	}

	/**
	 * Returns `true` if the subclass needs the poll loop
	 * (i.e. it overrides `onMatchUpdate`, `onMatchComplete`, `onMatchDelayed`, or `onMapChange`).
	 */
	private get _needsPolling(): boolean {
		return (
			this.onMatchUpdate !== undefined ||
			this.onMatchComplete !== undefined ||
			this.onMatchDelayed !== undefined ||
			this.onMapChange !== undefined
		);
	}

	/**
	 * TODO: Add documentation
	 */
	private get _retryConfig(): WorkflowStepConfig {
		const config: WorkflowStepConfig = {
			retries: this._fullConfig.retries,
		};

		if (this._fullConfig.timeout) {
			config.timeout = this._fullConfig.timeout;
		}

		return config;
	}

	/**
	 * TODO: Add documentation
	 */
	private get _tag(): string {
		return `[MatchTracker:${this.matchId}]`;
	}

	/**
	 * Returns the number of maps that have started (have score data).
	 * A map is considered started if either team has a non-null score.
	 */
	private _getActiveMapNumber(match: Match): number {
		return match.maps.filter(
			(m) => m.team1Score.total != null || m.team2Score.total != null,
		).length;
	}

	/**
	 * Attempts to fetch match data, returning null if it fails (used in poll loop).
	 * Does not throw — allows graceful degradation during transient outages.
	 */
	private async _fetchMatchDataSoft(matchId: number): Promise<Match | null> {
		try {
			return await this._fetchMatchData(matchId);
		} catch (err) {
			console.warn(
				`${this._tag} Fetch failed (will retry next poll): ${err instanceof Error ? err.message : String(err)}`,
			);
			return null;
		}
	}

	// -----------------------------------------------------------------------
	// Lifecycle hooks (override in subclass)
	// -----------------------------------------------------------------------

	/** Called once after the initial match data is fetched. */
	public onInit?(ctx: MatchTrackerContext): void | Promise<void>;

	/** Called once when the match transitions to live. */
	public onMatchStart?(ctx: MatchTrackerContext): void | Promise<void>;

	/** Called on each poll tick while the match is live. */
	public onMatchUpdate?(ctx: MatchTrackerContext): void | Promise<void>;

	/** Called once when the match transitions to completed. */
	public onMatchComplete?(ctx: MatchTrackerContext): void | Promise<void>;

	/** Called once when the match is confirmed delayed (still upcoming past its scheduled time). */
	public onMatchDelayed?(ctx: MatchTrackerContext): void | Promise<void>;

	/** Called each time the active map changes (e.g. map 1 → map 2). */
	public onMapChange?(ctx: MapChangeContext): void | Promise<void>;

	/**
	 * @deprecated Do NOT override the workflow's `run` method. Please use the provided hooks instead.
	 */
	public async run(
		event: WorkflowEvent<MatchTrackerEntrypointParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerResult> {
		const config = this._fullConfig;
		this.matchId = event.payload.matchId;

		const hasOnInit = this.onInit !== undefined;
		const hasOnMatchStart = this.onMatchStart !== undefined;
		const hasOnMatchUpdate = this.onMatchUpdate !== undefined;
		const hasOnMatchComplete = this.onMatchComplete !== undefined;
		const hasOnMatchDelayed = this.onMatchDelayed !== undefined;
		const hasOnMapChange = this.onMapChange !== undefined;
		if (
			!hasOnInit &&
			!hasOnMatchStart &&
			!hasOnMatchUpdate &&
			!hasOnMatchComplete &&
			!hasOnMatchDelayed &&
			!hasOnMapChange
		) {
			console.warn(`${this._tag} No lifecycle hooks overridden`);
		}

		console.debug(`${this._tag} Starting workflow for match: ${this.matchId}`);

		// ----- Initial fetch -----
		const match = await step.do('fetch-initial', this._retryConfig, async () =>
			this._fetchMatchData(event.payload.matchId),
		);
		console.debug(
			`${this._tag} Initial fetch complete — status: ${match.status}, maps: ${match.maps.length}`,
		);
		if (hasOnInit) {
			await this.onInit!({
				match,
				step,
			});
		}

		// ----- Staleness check -----
		if (isMatchStale(match, config.staleThresholdMs)) {
			console.debug(
				`${this._tag} Match is stale (live but scheduled >1 day ago), cancelling`,
			);
			return {
				data: null,
				status: 'stale',
			};
		}

		// ----- Already completed -----
		if (match.status === 'completed') {
			console.debug(`${this._tag} Match already completed`);

			if (hasOnMatchComplete) {
				await this.onMatchComplete!({
					match,
					step,
				});
			}

			return {
				data: match,
				status: 'complete',
			};
		}

		// ----- Already live + only `onMatchStart` hooked → early exit -----
		if (match.status === 'live' && hasOnMatchStart && !this._needsPolling) {
			console.debug(
				`${this._tag} Match already live, calling onMatchStart and exiting`,
			);

			await this.onMatchStart!({
				match,
				step,
			});

			return {
				data: match,
				status: 'complete',
			};
		}

		// ----- Upcoming handling -----
		let delayedCalled = false;
		if (match.status === 'upcoming') {
			// Check if match is delayed (scheduled time passed)
			if (
				hasOnMatchDelayed &&
				match.scheduledAt &&
				Date.now() - new Date(match.scheduledAt).getTime() >
					config.recentlyPassedThresholdMs
			) {
				await this.onMatchDelayed!({
					match,
					step,
				});
				delayedCalled = true;
			}

			await handleUpcomingMatch(
				step,
				'initial',
				match.scheduledAt,
				this._tag,
				config.recentlyPassedThresholdMs,
			);
		} else if (match.status === 'live') {
			console.debug(`${this._tag} Match is already live, starting polling...`);
		}

		// ----- Track status transitions and hook calls -----
		let previousStatus = match.status;
		let startCalled = false;
		let previousMapNumber = this._getActiveMapNumber(match);

		// If already live and `onMatchStart` is hooked, call it now
		if (match.status === 'live' && hasOnMatchStart) {
			await this.onMatchStart!({
				match,
				step,
			});

			startCalled = true;
		}

		// ----- Poll loop -----
		let consecutiveFailures = 0;
		const MAX_CONSECUTIVE_FAILURES = 5;

		for (let i = 0; i < this._maxPollIterations; i++) {
			const latest = await step.do(`fetch-${i}`, {}, async () =>
				this._fetchMatchDataSoft(event.payload.matchId),
			);

			if (latest === null) {
				consecutiveFailures++;
				console.warn(
					`${this._tag} Poll ${i} — fetch returned null (consecutive failures: ${consecutiveFailures}/${MAX_CONSECUTIVE_FAILURES})`,
				);

				if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
					console.warn(
						`${this._tag} Reached ${MAX_CONSECUTIVE_FAILURES} consecutive fetch failures, ending workflow`,
					);
					return {
						data: null,
						status: 'max_poll_overrun',
					};
				}

				await step.sleep(`poll-${i}`, `${config.pollInterval} seconds`);
				continue;
			}

			consecutiveFailures = 0;

			console.debug(
				`${this._tag} Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
			);

			// Staleness check
			if (isMatchStale(latest, config.staleThresholdMs)) {
				console.debug(`${this._tag} Poll ${i} — match is stale, cancelling`);
				return {
					data: null,
					status: 'stale',
				};
			}

			// Transition: upcoming → live
			if (
				previousStatus === 'upcoming' &&
				latest.status === 'live' &&
				hasOnMatchStart &&
				!startCalled
			) {
				await this.onMatchStart!({ match: latest, step });

				startCalled = true;
			}

			if (latest.status === 'completed') {
				console.debug(`${this._tag} Match completed`);
				if (hasOnMatchComplete) {
					await this.onMatchComplete!({ match: latest, step });
				}

				return {
					data: latest,
					status: 'complete',
				};
			}

			// Still upcoming (match delayed)
			if (latest.status === 'upcoming') {
				// Call `onMatchDelayed` once if match is confirmed delayed
				if (
					hasOnMatchDelayed &&
					!delayedCalled &&
					latest.scheduledAt &&
					Date.now() - new Date(latest.scheduledAt).getTime() >
						config.recentlyPassedThresholdMs
				) {
					await this.onMatchDelayed!({
						match: latest,
						step,
					});
					delayedCalled = true;
				}

				await handleUpcomingMatch(
					step,
					String(i),
					latest.scheduledAt,
					this._tag,
					config.recentlyPassedThresholdMs,
				);
				previousStatus = latest.status;
				continue;
			}

			// Live — call `onMatchUpdate` if hooked
			if (hasOnMatchUpdate) {
				await this.onMatchUpdate!({ match: latest, step });
			}

			// Check for map changes
			if (latest.status === 'live' && hasOnMapChange) {
				const currentMapNumber = this._getActiveMapNumber(latest);
				if (currentMapNumber > previousMapNumber) {
					await this.onMapChange!({
						match: latest,
						step,
						previousMapNumber,
						currentMapNumber,
					});
					previousMapNumber = currentMapNumber;
				}
			}

			// Early exit: only `onMatchStart` was hooked and it's been called
			if (hasOnMatchStart && !this._needsPolling && startCalled) {
				console.debug(
					`${this._tag} onMatchStart called, no other hooks — exiting early`,
				);

				return {
					data: latest,
					status: 'complete',
				};
			}

			await step.sleep(`poll-${i}`, `${config.pollInterval} seconds`);
			previousStatus = latest.status;
		}

		console.debug(
			`${this._tag} Reached max poll iterations (${this._maxPollIterations}), ending workflow`,
		);

		return {
			data: null,
			status: 'max_poll_overrun',
		};
	}
}

export type { MapChangeContext, Match, MatchTrackerContext };
