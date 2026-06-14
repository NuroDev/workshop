import { parseMatch } from '@vlr-gg/parser';
import type { ParsedMatch as Match } from '@vlr-gg/parser/types';
import { client as vlr } from '@vlr-gg/vlr-client';
import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';
import {
	type ActiveRoundInfo,
	getActiveRoundInfo,
	handleUpcomingMatch,
	isMatchStale,
	totalRoundsPlayed,
} from '~/utils/match-tracker-helpers';

type MatchTrackerHook = (match: Match) => void | Promise<void>;
type MatchTrackerRoundUpdateHook = (
	match: Match,
	round: ActiveRoundInfo,
) => void | Promise<void>;

interface DefineMatchTrackerOptions {
	/**
	 * Advanced tuning options for the polling state machine.
	 */
	advanced?: {
		/**
		 * Maximum workflow lifetime in hours before force-stopping.
		 *
		 * @default 6 // hours
		 */
		maxLifetime?: number;

		/**
		 * Maximum duration of a single `sleepUntil` while a match is still
		 * upcoming.
		 *
		 * Sleeps targeting further than this in the future are capped to
		 * `scheduledAt - maxUpcomingSleepMs`, after which the workflow
		 * slow-polls (5 min) until the match goes live.
		 *
		 * This lets us detect matches that start earlier than scheduled
		 * - e.g. when a preceding match in the same day's slate finishes
		 * ahead of time.
		 *
		 * @default 30 * 60 * 1000 // 30 minutes
		 */
		maxUpcomingSleepMs?: number;

		/**
		 * Milliseconds after which a recently-passed scheduled start time
		 * is still considered "recent" enough to poll immediately.
		 *
		 * @default 30 * 60 * 1000 // 30 minutes
		 */
		recentlyPassedThresholdMs?: number;

		/**
		 * Milliseconds after a scheduled start for a live match to be
		 * considered stale/unreliable.
		 *
		 * @default 24 * 60 * 60 * 1000 // 1 day
		 */
		staleThresholdMs?: number;
	};

	/**
	 * Lifecycle hooks fired as the match transitions through its states.
	 */
	hooks?: {
		/**
		 * Fires once when the match transitions to `completed`.
		 */
		onComplete?: MatchTrackerHook;

		/**
		 * Fires once when the match is confirmed delayed
		 * (still `upcoming` past its scheduled start time).
		 */
		onDelayed?: MatchTrackerHook;

		/**
		 * Fires once for each round that completes while the match is `live`.
		 *
		 * The second argument carries the active `mapNumber`, the `roundNumber`
		 * on that map, and `totalRounds` played across the series.
		 */
		onRoundUpdate?: MatchTrackerRoundUpdateHook;

		/**
		 * Fires once when the match transitions to `live`.
		 */
		onStart?: MatchTrackerHook;
	};

	/**
	 * Milliseconds between poll iterations while a match is live.
	 *
	 * @default 15 * 1000 // 15 seconds
	 */
	interval?: number;

	/**
	 * Retry configuration applied to fetch steps.
	 */
	retries?: WorkflowStepConfig['retries'];

	/**
	 * Optional per-step timeout applied to fetch steps.
	 */
	timeout?: WorkflowStepConfig['timeout'];
}

type MatchTrackerResult =
	| { data: Match; status: 'complete' }
	| { data: null; status: 'max_poll_overrun' }
	| { data: null; status: 'skipped' }
	| { data: null; status: 'stale' };

interface WorkflowParams {
	matchId: number;
}

type MatchTrackerWorkflowClass = new (
	ctx: ExecutionContext,
	env: Env,
) => WorkflowEntrypoint<Env, WorkflowParams> & {
	matchId: number | null;
	run(
		event: WorkflowEvent<WorkflowParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerResult>;
};

const DEFAULT_OPTIONS = {
	advanced: {
		maxLifetime: 6, // hours
		maxUpcomingSleepMs: 30 * 60 * 1000, // 30 mins
		recentlyPassedThresholdMs: 30 * 60 * 1000, // 30 mins
		staleThresholdMs: 24 * 60 * 60 * 1000, // 24 hours
	},
	interval: 15 * 1000,
	retries: {
		backoff: 'exponential',
		delay: '5 seconds',
		limit: 3,
	},
} satisfies DefineMatchTrackerOptions;

const MAX_CONSECUTIVE_FAILURES = 5;

/**
 * Builds a `WorkflowEntrypoint` class that monitors a single VLR.gg match
 * through its full lifecycle and invokes the supplied hooks on transitions.
 */
export function defineMatchTracker(
	options: DefineMatchTrackerOptions = {},
): MatchTrackerWorkflowClass {
	const config = {
		interval: options.interval ?? DEFAULT_OPTIONS.interval,
		maxLifetime:
			options.advanced?.maxLifetime ?? DEFAULT_OPTIONS.advanced.maxLifetime,
		maxUpcomingSleepMs:
			options.advanced?.maxUpcomingSleepMs ??
			DEFAULT_OPTIONS.advanced.maxUpcomingSleepMs,
		recentlyPassedThresholdMs:
			options.advanced?.recentlyPassedThresholdMs ??
			DEFAULT_OPTIONS.advanced.recentlyPassedThresholdMs,
		staleThresholdMs:
			options.advanced?.staleThresholdMs ??
			DEFAULT_OPTIONS.advanced.staleThresholdMs,
	};

	const retryConfig: WorkflowStepConfig = {
		retries: Object.assign({}, DEFAULT_OPTIONS.retries, options.retries),
		...(options.timeout ? { timeout: options.timeout } : {}),
	};

	const onStart = options.hooks?.onStart;
	const onRoundUpdate = options.hooks?.onRoundUpdate;
	const onComplete = options.hooks?.onComplete;
	const onDelayed = options.hooks?.onDelayed;

	return class extends WorkflowEntrypoint<Env, WorkflowParams> {
		public matchId: number | null = null;

		private get _tag(): string {
			return `[MatchTracker:${this.matchId}]`;
		}

		private async _fetchMatchData(matchId: number): Promise<Match> {
			console.debug(`${this._tag} Fetching match`);

			const response = await vlr('/:id', { id: String(matchId) });
			if (!response.ok) {
				throw new Error(
					`VLR.gg API error: ${response.status} ${response.statusText}`,
				);
			}

			const html = await response.text();
			console.debug(`${this._tag} Received ${html.length} bytes`);

			const result = parseMatch(html, matchId);
			if (result.isErr()) throw result.error;

			return result.value;
		}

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

		async run(
			event: WorkflowEvent<WorkflowParams>,
			step: WorkflowStep,
		): Promise<MatchTrackerResult> {
			this.matchId = event.payload.matchId;
			console.debug(`${this._tag} Starting workflow`);

			if (!Number.isFinite(config.interval) || config.interval <= 0) {
				throw new Error(
					`${this._tag} Invalid interval: ${config.interval} (must be a positive number of milliseconds)`,
				);
			}

			const maxPollIterations = Math.floor(
				(config.maxLifetime * 60 * 60 * 1000) / config.interval,
			);

			const match = await step.do('fetch-initial', retryConfig, async () =>
				this._fetchMatchData(event.payload.matchId),
			);
			console.debug(
				`${this._tag} Initial fetch complete — status: ${match.status}, maps: ${match.maps.length}`,
			);

			if (isMatchStale(match, config.staleThresholdMs)) {
				console.debug(`${this._tag} Match is stale, cancelling`);
				return { data: null, status: 'stale' };
			}

			if (match.status === 'completed') {
				console.debug(`${this._tag} Match already completed`);
				if (onComplete)
					await step.do('hook-complete-initial', async () => {
						await onComplete(match);
					});

				return {
					data: match,
					status: 'complete',
				};
			}

			let delayedCalled = false;
			let startCalled = false;
			let previousStatus = match.status;
			let previousRoundCount =
				match.status === 'live' ? totalRoundsPlayed(match) : 0;

			if (match.status === 'upcoming') {
				const shouldFireDelayed = await step.do(
					'check-delayed-initial',
					async () =>
						Boolean(
							match.scheduledAt &&
							Date.now() - new Date(match.scheduledAt).getTime() >
								config.recentlyPassedThresholdMs,
						),
				);

				if (onDelayed && shouldFireDelayed) {
					await step.do('hook-delayed-initial', async () => {
						await onDelayed(match);
					});
					delayedCalled = true;
				}

				await handleUpcomingMatch({
					maxUpcomingSleepMs: config.maxUpcomingSleepMs,
					recentlyPassedMs: config.recentlyPassedThresholdMs,
					scheduledAt: match.scheduledAt,
					step,
					stepName: 'initial',
					tag: this._tag,
				});
			} else if (match.status === 'live') {
				console.debug(`${this._tag} Match is already live, starting polling...`);
				if (onStart) {
					await step.do('hook-start-initial', async () => {
						await onStart(match);
					});
					startCalled = true;
				}
			}

			let consecutiveFailures = 0;

			for (let i = 0; i < maxPollIterations; i++) {
				const latest = await step.do(`fetch-${i}`, retryConfig, async () =>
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
						return { data: null, status: 'max_poll_overrun' };
					}

					await step.sleep(`poll-${i}`, config.interval);
					continue;
				}

				consecutiveFailures = 0;

				console.debug(
					`${this._tag} Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
				);

				if (isMatchStale(latest, config.staleThresholdMs)) {
					console.debug(`${this._tag} Poll ${i} — match is stale, cancelling`);
					return { data: null, status: 'stale' };
				}

				if (
					previousStatus === 'upcoming' &&
					latest.status === 'live' &&
					!startCalled
				) {
					if (onStart)
						await step.do(`hook-start-${i}`, async () => {
							await onStart(latest);
						});

					startCalled = true;
					previousRoundCount = totalRoundsPlayed(latest);
				}

				if (latest.status === 'completed') {
					console.debug(`${this._tag} Match completed`);
					if (onComplete)
						await step.do(`hook-complete-${i}`, async () => {
							await onComplete(latest);
						});

					return {
						data: latest,
						status: 'complete',
					};
				}

				if (latest.status === 'upcoming') {
					const shouldFireDelayed = await step.do(
						`check-delayed-${i}`,
						async () =>
							Boolean(
								latest.scheduledAt &&
								Date.now() - new Date(latest.scheduledAt).getTime() >
									config.recentlyPassedThresholdMs,
							),
					);

					if (onDelayed && !delayedCalled && shouldFireDelayed) {
						await step.do(`hook-delayed-${i}`, async () => {
							await onDelayed(latest);
						});
						delayedCalled = true;
					}

					await handleUpcomingMatch({
						maxUpcomingSleepMs: config.maxUpcomingSleepMs,
						recentlyPassedMs: config.recentlyPassedThresholdMs,
						scheduledAt: latest.scheduledAt,
						step,
						stepName: String(i),
						tag: this._tag,
					});
					previousStatus = latest.status;
					continue;
				}

				const currentRoundCount = totalRoundsPlayed(latest);
				if (currentRoundCount > previousRoundCount) {
					const activeRound = getActiveRoundInfo(latest);
					console.debug(
						`${this._tag} Round update — ${previousRoundCount} → ${currentRoundCount}`,
					);
					if (onRoundUpdate && activeRound)
						await step.do(`hook-round-${i}`, async () => {
							await onRoundUpdate(latest, activeRound);
						});

					previousRoundCount = currentRoundCount;
				}

				await step.sleep(`poll-${i}`, config.interval);
				previousStatus = latest.status;
			}

			console.debug(
				`${this._tag} Reached max poll iterations (${maxPollIterations}), ending workflow`,
			);

			return { data: null, status: 'max_poll_overrun' };
		}
	};
}
