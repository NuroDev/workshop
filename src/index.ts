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
import { MatchTrackerConfig, MatchTrackerResult } from '~/types';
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

		const response = await vlr[':id'][':slug'].$get({
			param: {
				id: String(matchId),
			},
		});
		if (!response.ok) throw response;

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
	 * (i.e. it overrides `onUpdate` or `onComplete`).
	 */
	private get _needsPolling(): boolean {
		return this.onUpdate !== undefined || this.onComplete !== undefined;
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

	// -----------------------------------------------------------------------
	// Lifecycle hooks (override in subclass)
	// -----------------------------------------------------------------------

	/** Called once when the match transitions to live. */
	public onStart?(match: Match): void | Promise<void>;

	/** Called on each poll tick while the match is live. */
	public onUpdate?(match: Match): void | Promise<void>;

	/** Called once when the match transitions to completed. */
	public onComplete?(match: Match): void | Promise<void>;

	/**
	 * @deprecated Do NOT override the workflow's `run` method. Please use the provided hooks instead.
	 */
	public async run(
		event: WorkflowEvent<MatchTrackerEntrypointParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerResult> {
		const config = this._fullConfig;
		this.matchId = event.payload.matchId;

		const hasOnStart = this.onStart !== undefined;
		const hasOnUpdate = this.onUpdate !== undefined;
		const hasOnComplete = this.onComplete !== undefined;
		if (!hasOnStart && !hasOnUpdate && !hasOnComplete) {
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

			if (hasOnComplete) {
				await step.do('hook-on-complete', this._retryConfig, async () => {
					await this.onComplete!(match);
				});
			}

			return {
				data: match,
				status: 'complete',
			};
		}

		// ----- Already live + only `onStart` hooked → early exit -----
		if (match.status === 'live' && hasOnStart && !this._needsPolling) {
			console.debug(`${this._tag} Match already live, calling onStart and exiting`);

			await step.do('hook-on-start', this._retryConfig, async () => {
				await this.onStart!(match);
			});

			return {
				data: match,
				status: 'complete',
			};
		}

		// ----- Upcoming handling -----
		if (match.status === 'upcoming') {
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

		// ----- Track status transitions -----
		let previousStatus = match.status;
		let startCalled = false;

		// If already live and `onStart` is hooked, call it now
		if (match.status === 'live' && hasOnStart) {
			await step.do('hook-on-start', this._retryConfig, async () => {
				await this.onStart!(match);
			});

			startCalled = true;
		}

		// ----- Poll loop -----
		for (let i = 0; i < this._maxPollIterations; i++) {
			const latest = await step.do(`fetch-${i}`, this._retryConfig, async () =>
				this._fetchMatchData(event.payload.matchId),
			);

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
				hasOnStart &&
				!startCalled
			) {
				await step.do(`hook-on-start-${i}`, this._retryConfig, async () => {
					await this.onStart!(latest);
				});

				startCalled = true;
			}

			if (latest.status === 'completed') {
				console.debug(`${this._tag} Match completed`);
				if (hasOnComplete) {
					await step.do(
						`hook-on-complete-${i}`,
						this._retryConfig,
						async () => {
							await this.onComplete!(latest);
						},
					);
				}

				return {
					data: latest,
					status: 'complete',
				};
			}

			// Still upcoming (match delayed)
			if (latest.status === 'upcoming') {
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

			// Live — call `onUpdate` if hooked
			if (hasOnUpdate) {
				await step.do(`hook-on-update-${i}`, this._retryConfig, async () => {
					await this.onUpdate!(latest);
				});
			}

			// Early exit: only `onStart` was hooked and it's been called
			if (hasOnStart && !this._needsPolling && startCalled) {
				console.debug(
					`${this._tag} onStart called, no other hooks — exiting early`,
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

export type { Match };
