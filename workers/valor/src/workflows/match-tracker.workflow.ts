import { parseMatch } from '@vlr-gg/parser';
import type { MatchStatus, ParsedMatch as Match } from '@vlr-gg/parser/types';
import { client as vlr } from '@vlr-gg/vlr-client';
import type { EventTier } from '@vlr-gg/vlr-client/constants';
import { WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep, WorkflowStepConfig } from 'cloudflare:workers';

import {
	buildLiveScoreboardMessage,
	buildMapCompleteMessage,
	buildMatchCompleteMessage,
	buildMatchStartMessage,
	buildThreadName,
	buildThreadTags,
	editDiscordMessage,
	sendDiscordMessage,
	updateDiscordThread,
} from '#/utils/discord.ts';
import type { DiscordPost, SendDiscordMessageOptions } from '#/utils/discord.ts';
import {
	getActiveRoundInfo,
	handleUpcomingMatch,
	isMatchStale,
	totalRoundsPlayed,
} from '#/utils/match-tracker-helpers.ts';
import type { ActiveRoundInfo } from '#/utils/match-tracker-helpers.ts';

/**
 * Milliseconds between poll iterations while a match is live.
 *
 * 30s keeps start/complete notifications timely while staying polite to
 * VLR.gg — the site itself doesn't refresh scores meaningfully faster,
 * and each live tracker sustains this rate for hours.
 */
const INTERVAL_MS = 30 * 1000;

/**
 * Upper bound applied to an upstream `Retry-After` before it is used as a
 * poll delay, so a hostile/buggy header can't stall a tracker for hours.
 */
const RETRY_AFTER_CAP_MS = 5 * 60 * 1000;

/**
 * Fast poll budget in hours at the live poll interval
 */
const FAST_POLL_HOURS = 6;

/**
 * Poll iterations that fit in the fast poll budget
 */
const MAX_POLL_ITERATIONS = Math.floor((FAST_POLL_HOURS * 60 * 60 * 1000) / INTERVAL_MS);

const RESULT_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const RESULT_CHECK_HOURS = 48;
const MAX_RESULT_CHECKS =
	(RESULT_CHECK_HOURS * 60 * 60 * 1000) / RESULT_CHECK_INTERVAL_MS;

/**
 * Maximum duration of a single `sleepUntil` while a match is still upcoming.
 * Sleeps targeting further out are capped to `scheduledAt - this`, after which
 * the workflow slow-polls until the match goes live — letting us catch matches
 * that start earlier than scheduled.
 */
const MAX_UPCOMING_SLEEP_MS = 30 * 60 * 1000;

/**
 * Milliseconds after which a recently-passed scheduled start is still "recent"
 * enough to poll at the live interval (and below which a delay isn't yet reported).
 */
const RECENTLY_PASSED_THRESHOLD_MS = 30 * 60 * 1000;

/**
 * Milliseconds after a scheduled start for a live match to be considered stale
 */
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

/**
 * Consecutive soft-fetch failures before the workflow gives up
 */
const MAX_CONSECUTIVE_FAILURES = 5;

/**
 * Retry policy applied to fetch steps
 */
const RETRY_CONFIG: WorkflowStepConfig = {
	retries: {
		backoff: 'exponential',
		delay: '5 seconds',
		limit: 3,
	},
};

/**
 * A hook step's cached result. Instances started before match threads existed
 * cached the start message id as a string and nothing for other hooks.
 */
type CachedPost = DiscordPost | string | null | undefined;

type MatchTrackerResult =
	| { data: Match; status: 'cancelled' }
	| { data: Match; status: 'complete' }
	| { data: Match; status: 'forfeited' }
	| { data: null; status: 'max_poll_overrun' }
	| { data: null; status: 'stale' };

type UnresolvedStatus = Extract<MatchTrackerResult, { data: null }>['status'];

interface WorkflowParams {
	matchId: number;
	/** Discovery tier; absent for trackers dispatched before tier tags existed. */
	tier?: EventTier | null;
}

/**
 * Mutable state carried across poll iterations
 */
interface PollState {
	delayedCalled: boolean;
	previousActiveMapNumber: number;
	previousRoundCount: number;
	previousStatus: MatchStatus;
	startCalled: boolean;
	startMessageId: string | null;
	threadId: string | null;
}

/**
 * Result of a soft fetch: the parsed match, or `null` plus the upstream
 * `Retry-After` delay (if any) when the fetch failed
 */
interface SoftFetchResult {
	match: Match | null;
	retryAfterMs: number | null;
	staleWhenFetched?: boolean;
}

interface MatchObservation {
	match: Match;
	staleWhenFetched: boolean;
}

/**
 * HTTP failure from VLR.gg carrying the parsed `Retry-After` delay, so the
 * poll loop can honour it instead of re-polling on the fixed interval.
 */
class VlrHttpError extends Error {
	constructor(
		message: string,
		public readonly retryAfterMs: number | null,
	) {
		super(message);
		this.name = 'VlrHttpError';
	}
}

interface HandleUpcomingOptions {
	delayedCalled: boolean;
	match: Match;
	step: WorkflowStep;
	stepName: string;
}

interface HookOptions {
	match: Match;
	state: PollState;
	step: WorkflowStep;
	stepId: string | number;
}

interface RoundUpdateOptions extends HookOptions {
	round: ActiveRoundInfo;
}

interface MapCompleteOptions extends HookOptions {
	mapNumber: number;
}

/** Narrows a cached hook result to a post; legacy results carry no thread. */
function readPost(post: CachedPost): DiscordPost | null {
	return typeof post === 'object' ? post : null;
}

/**
 * Monitors a single VLR.gg match through its full lifecycle and posts Discord
 * notifications on start / complete into one forum thread per match.
 *
 * The first post creates the thread; its id comes back in that hook step's
 * cached result, so replays and retries reuse it instead of creating another.
 *
 * Dispatched per match by `MatchDiscoveryWorkflow` via `env.MATCH_TRACKER`.
 * Step IDs are kept unique per iteration (`fetch-${i}` / `poll-${i}` / etc.) so
 * workflow replay stays stable.
 */
export class MatchTrackerWorkflow extends WorkflowEntrypoint<Env, WorkflowParams> {
	public instanceId: string | null = null;
	public matchId: number | null = null;
	public tier: EventTier | null = null;

	private get _tag(): string {
		return `[MatchTracker:${this.matchId}]`;
	}

	async run(
		event: WorkflowEvent<WorkflowParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerResult> {
		const { matchId, tier } = event.payload;
		this.instanceId = event.instanceId;
		this.matchId = matchId;
		this.tier = tier ?? null;
		console.debug(`${this._tag} Starting workflow`);

		const initial: MatchObservation | Match = await step.do(
			'fetch-initial',
			RETRY_CONFIG,
			async () => this._fetchMatchObservation(matchId),
		);
		const match = 'match' in initial ? initial.match : initial;
		console.debug(
			`${this._tag} Initial fetch complete — status: ${match.status}, maps: ${match.maps.length}`,
		);

		if ('match' in initial && initial.staleWhenFetched) {
			console.debug(`${this._tag} Match is stale, cancelling`);
			this._notifyOps('went stale before tracking');
			return { data: null, status: 'stale' };
		}

		const state: PollState = {
			delayedCalled: false,
			previousActiveMapNumber:
				match.status === 'live' ? (getActiveRoundInfo(match)?.mapNumber ?? 0) : 0,
			previousRoundCount: match.status === 'live' ? totalRoundsPlayed(match) : 0,
			previousStatus: match.status,
			startCalled: false,
			startMessageId: null,
			threadId: null,
		};

		const terminal = await this._finishIfTerminal({
			match,
			state,
			step,
			stepId: 'initial',
		});
		if (terminal) return terminal;

		if (match.status === 'upcoming') {
			state.delayedCalled = await this._handleUpcoming({
				delayedCalled: state.delayedCalled,
				match,
				step,
				stepName: 'initial',
			});
		} else {
			console.debug(`${this._tag} Match is already live, starting polling...`);
			await this._onStart({ match, state, step, stepId: 'initial' });
			state.startCalled = true;
		}

		return this._pollLoop(step, match, state);
	}

	/**
	 * Fast-polls the match until it completes, goes stale, or hits the poll /
	 * consecutive-failure caps.
	 */
	private async _pollLoop(
		step: WorkflowStep,
		initialMatch: Match,
		state: PollState,
	): Promise<MatchTrackerResult> {
		let consecutiveFailures = 0;
		let lastMatch = initialMatch;

		for (let i = 0; i < MAX_POLL_ITERATIONS; i++) {
			const {
				match: latest,
				retryAfterMs,
				staleWhenFetched,
			} = await step.do(`fetch-${i}`, RETRY_CONFIG, async () =>
				this._fetchMatchDataSoft(initialMatch.id),
			);

			if (latest === null) {
				consecutiveFailures++;
				console.warn(
					`${this._tag} Poll ${i} — fetch returned null (consecutive failures: ${consecutiveFailures}/${MAX_CONSECUTIVE_FAILURES})`,
				);

				if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
					this._notifyOps(
						`hit ${MAX_CONSECUTIVE_FAILURES} consecutive fetch failures`,
					);
					return this._recoverResult(
						{ match: lastMatch, state, step },
						'max_poll_overrun',
					);
				}

				// Honour the upstream Retry-After (capped) instead of the
				// fixed interval when VLR.gg asked us to back off.
				const backoffMs = retryAfterMs
					? Math.min(Math.max(retryAfterMs, INTERVAL_MS), RETRY_AFTER_CAP_MS)
					: INTERVAL_MS;
				await step.sleep(`poll-${i}`, backoffMs);
				continue;
			}

			consecutiveFailures = 0;
			lastMatch = latest;

			console.debug(
				`${this._tag} Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
			);

			if (staleWhenFetched) {
				this._notifyOps('went stale (live >24h past schedule)');
				return this._recoverResult({ match: latest, state, step }, 'stale');
			}

			if (
				state.previousStatus === 'upcoming' &&
				latest.status === 'live' &&
				!state.startCalled
			) {
				await this._onStart({ match: latest, state, step, stepId: i });
				state.startCalled = true;
				state.previousActiveMapNumber =
					getActiveRoundInfo(latest)?.mapNumber ?? 0;
				state.previousRoundCount = totalRoundsPlayed(latest);
			}

			const terminal = await this._finishIfTerminal({
				match: latest,
				state,
				step,
				stepId: i,
			});
			if (terminal) return terminal;

			if (latest.status === 'upcoming') {
				state.delayedCalled = await this._handleUpcoming({
					delayedCalled: state.delayedCalled,
					match: latest,
					step,
					stepName: String(i),
				});
				state.previousStatus = latest.status;
				continue;
			}

			const activeRound = getActiveRoundInfo(latest);

			// A new map going active means the previous one finished (the
			// match-complete branch above already covers the final map).
			if (
				activeRound &&
				state.previousActiveMapNumber > 0 &&
				activeRound.mapNumber > state.previousActiveMapNumber
			) {
				await this._onMapComplete({
					mapNumber: state.previousActiveMapNumber,
					match: latest,
					state,
					step,
					stepId: i,
				});
			}
			if (activeRound) state.previousActiveMapNumber = activeRound.mapNumber;

			const currentRoundCount = totalRoundsPlayed(latest);
			if (currentRoundCount > state.previousRoundCount) {
				console.debug(
					`${this._tag} Round update — ${state.previousRoundCount} → ${currentRoundCount}`,
				);
				if (activeRound)
					await this._onRoundUpdate({
						match: latest,
						round: activeRound,
						state,
						step,
						stepId: i,
					});
				state.previousRoundCount = currentRoundCount;
			}

			await step.sleep(`poll-${i}`, INTERVAL_MS);
			state.previousStatus = latest.status;
		}

		this._notifyOps(
			`hit the ${FAST_POLL_HOURS}h fast poll budget while still tracking`,
		);
		return this._recoverResult({ match: lastMatch, state, step }, 'max_poll_overrun');
	}

	private async _recoverResult(
		{ match, state, step }: Omit<HookOptions, 'stepId'>,
		status: UnresolvedStatus,
	): Promise<MatchTrackerResult> {
		if (!state.threadId) return { data: null, status };

		for (let i = 0; i < MAX_RESULT_CHECKS; i++) {
			await step.sleep(`wait-for-result-${i}`, RESULT_CHECK_INTERVAL_MS);
			const { match: latest } = await step.do(`fetch-result-${i}`, async () =>
				this._fetchMatchDataSoft(match.id),
			);
			if (!latest) continue;
			const terminal = await this._finishIfTerminal({
				match: latest,
				state,
				step,
				stepId: `recovery-${i}`,
			});
			if (terminal) return terminal;
		}

		this._notifyOps(
			`has no confirmed result after ${RESULT_CHECK_HOURS}h of rechecks`,
		);
		await this._archiveThread({ match, state, step, stepId: 'unresolved' }, false);
		return { data: null, status };
	}

	private async _finishIfTerminal(
		options: HookOptions,
	): Promise<MatchTrackerResult | null> {
		const { match } = options;
		if (match.status === 'cancelled') {
			this._notifyOps('was cancelled on VLR.gg');
			await this._archiveThread(options, false);
			return { data: match, status: 'cancelled' };
		}
		if (match.status !== 'completed' && match.status !== 'forfeited') return null;

		await this._onComplete(options);
		return {
			data: match,
			status: match.status === 'forfeited' ? 'forfeited' : 'complete',
		};
	}

	/**
	 * Fires the (log-only) delayed hook when an upcoming match is past its
	 * scheduled start, then sleeps via the smart upcoming-match strategy.
	 * Returns the updated `delayedCalled` flag.
	 */
	private async _handleUpcoming({
		delayedCalled,
		match,
		step,
		stepName,
	}: HandleUpcomingOptions): Promise<boolean> {
		const shouldFireDelayed = await step.do(`check-delayed-${stepName}`, async () =>
			Boolean(
				match.scheduledAt &&
				Date.now() - new Date(match.scheduledAt).getTime() >
					RECENTLY_PASSED_THRESHOLD_MS,
			),
		);

		let nextDelayedCalled = delayedCalled;
		if (!delayedCalled && shouldFireDelayed) {
			await this._onDelayed(step, stepName, match);
			nextDelayedCalled = true;
		}

		await handleUpcomingMatch({
			livePollMs: INTERVAL_MS,
			maxUpcomingSleepMs: MAX_UPCOMING_SLEEP_MS,
			recentlyPassedMs: RECENTLY_PASSED_THRESHOLD_MS,
			scheduledAt: match.scheduledAt,
			step,
			stepName,
			tag: this._tag,
		});

		return nextDelayedCalled;
	}

	/**
	 * Fetches and parses the match, throwing on HTTP or parse failure.
	 * HTTP failures throw {@link VlrHttpError} carrying any `Retry-After`.
	 */
	private async _fetchMatchData(matchId: number): Promise<Match> {
		console.debug(`${this._tag} Fetching match`);

		const response = await vlr('/:id', { id: String(matchId) });
		if (!response.ok) {
			const retryAfterSeconds = Number.parseInt(
				response.headers.get('Retry-After') ?? '',
				10,
			);
			throw new VlrHttpError(
				`VLR.gg API error: ${response.status} ${response.statusText}`,
				Number.isNaN(retryAfterSeconds) ? null : retryAfterSeconds * 1000,
			);
		}

		const html = await response.text();
		console.debug(`${this._tag} Received ${html.length} bytes`);

		const result = parseMatch(html, matchId);
		if (result.isErr()) throw result.error;

		return result.value;
	}

	/**
	 * Like `_fetchMatchData` but swallows errors, returning a `null` match
	 * plus the upstream `Retry-After` delay when one was sent
	 */
	private async _fetchMatchDataSoft(matchId: number): Promise<SoftFetchResult> {
		try {
			return {
				...(await this._fetchMatchObservation(matchId)),
				retryAfterMs: null,
			};
		} catch (error) {
			console.warn(
				`${this._tag} Fetch failed (will retry next poll): ${error instanceof Error ? error.message : String(error)}`,
			);
			return {
				match: null,
				retryAfterMs: error instanceof VlrHttpError ? error.retryAfterMs : null,
			};
		}
	}

	private async _fetchMatchObservation(matchId: number): Promise<MatchObservation> {
		const match = await this._fetchMatchData(matchId);
		return { match, staleWhenFetched: isMatchStale(match, STALE_THRESHOLD_MS) };
	}

	/**
	 * Posts the match-start component message (with an `@here` ping) and
	 * records its message id, used to edit the components in place as the
	 * match progresses. A legacy cached id points at a channel message outside
	 * the thread, so it is dropped and the scoreboard is not edited.
	 */
	private async _onStart({ match, state, step, stepId }: HookOptions): Promise<void> {
		const post: CachedPost = await this._notify(
			step,
			`hook-start-${stepId}`,
			async (idempotencyKey) => {
				console.debug(`${this._tag} Match started`);
				return sendDiscordMessage(buildMatchStartMessage(match), {
					...this._threadTarget(match, state),
					idempotencyKey,
					pingHere: true,
				});
			},
		);
		const posted = readPost(post);
		state.threadId = posted?.channelId ?? state.threadId;
		state.startMessageId = posted?.messageId ?? null;
	}

	/**
	 * Targets the match thread, or names and tags the thread a post creates when
	 * none exists yet (first post, or an instance started before threads).
	 */
	private _threadTarget(
		match: Match,
		state: PollState,
	): Omit<SendDiscordMessageOptions, 'idempotencyKey' | 'pingHere'> {
		return {
			tagNames: buildThreadTags(match, this.tier),
			threadId: state.threadId,
			threadName: buildThreadName(match),
		};
	}

	/**
	 * Posts the match-complete component message (no ping), then retags the
	 * thread Completed or Forfeited and archives it. The thread stays unlocked.
	 */
	private async _onComplete({
		match,
		state,
		step,
		stepId,
	}: HookOptions): Promise<void> {
		const post: CachedPost = await this._notify(
			step,
			`hook-complete-${stepId}`,
			async (idempotencyKey) => {
				console.debug(`${this._tag} Match complete`);
				return sendDiscordMessage(buildMatchCompleteMessage(match), {
					...this._threadTarget(match, state),
					idempotencyKey,
				});
			},
		);
		state.threadId = readPost(post)?.channelId ?? state.threadId;
		await this._archiveThread({ match, state, step, stepId });
	}

	private async _archiveThread(
		{ match, state, step, stepId }: HookOptions,
		includeStatus = true,
	): Promise<void> {
		const { threadId } = state;
		if (!threadId) return;
		await this._notify(step, `hook-archive-${stepId}`, async () =>
			updateDiscordThread(threadId, {
				archived: true,
				tagNames: buildThreadTags(match, this.tier, includeStatus),
			}),
		);
	}

	/**
	 * Log-only delayed hook. Fires once when an upcoming match is past its
	 * scheduled start.
	 *
	 * TODO(@nurodev): wire to a Discord component message once one exists.
	 */
	private async _onDelayed(
		step: WorkflowStep,
		stepId: string | number,
		match: Match,
	): Promise<void> {
		await step.do(`hook-delayed-${stepId}`, async () => {
			console.debug(
				`${this._tag} Match delayed — still upcoming past scheduled start (${match.scheduledAt ?? 'no scheduled time'})`,
			);
		});
	}

	/**
	 * Round-update hook. Fires once per completed round during live play and
	 * edits the match-start message into a live scoreboard (a new message per
	 * round would spam the thread; an in-place edit keeps one message fresh).
	 * Falls back to log-only when the start message id is unknown.
	 */
	private async _onRoundUpdate({
		match,
		round,
		state,
		step,
		stepId,
	}: RoundUpdateOptions): Promise<void> {
		await this._notify(step, `hook-round-${stepId}`, async () => {
			console.debug(
				`${this._tag} Round update — map ${round.mapNumber}, round ${round.roundNumber}, total ${round.totalRounds}`,
			);
			if (!state.startMessageId || !state.threadId) return;

			const message = buildLiveScoreboardMessage(match, round);
			await editDiscordMessage(
				{ messageId: state.startMessageId, threadId: state.threadId },
				message,
			);
		});
	}

	/**
	 * Posts the map-complete component message when a mid-series map finishes (no ping).
	 * The final map is covered by the match-complete message instead.
	 */
	private async _onMapComplete({
		mapNumber,
		match,
		state,
		step,
		stepId,
	}: MapCompleteOptions): Promise<void> {
		const post: CachedPost = await this._notify(
			step,
			`hook-map-${stepId}`,
			async (idempotencyKey) => {
				console.debug(`${this._tag} Map ${mapNumber} complete`);
				const message = buildMapCompleteMessage(match, mapNumber);
				if (!message) return null;

				return sendDiscordMessage(message, {
					...this._threadTarget(match, state),
					idempotencyKey,
				});
			},
		);
		state.threadId = readPost(post)?.channelId ?? state.threadId;
	}

	/**
	 * Runs one Discord write as its own retried step, so a retry never repeats
	 * another write. `write` gets a key that is the same on every attempt, so a
	 * retry of a post that landed returns the first post. A write that still
	 * fails after its retries, or fails with a permanent 4xx, is logged and
	 * skipped: one lost notification must not end the tracker.
	 */
	private async _notify<T extends Rpc.Serializable<T>>(
		step: WorkflowStep,
		name: string,
		write: (idempotencyKey: string) => Promise<T>,
	): Promise<T | null> {
		try {
			return await step.do<T>(name, RETRY_CONFIG, () =>
				write(`${this.instanceId}/${name}`),
			);
		} catch (error) {
			console.error(
				`${this._tag} ${name} failed after retries: ${error instanceof Error ? error.message : String(error)}`,
			);
			return null;
		}
	}

	/**
	 * Logs an abnormal exit (`stale` / `max_poll_overrun` / failure cap /
	 * `cancelled`) in a consistent shape. The workflow's terminal status is
	 * also visible on the instance itself.
	 */
	private _notifyOps(summary: string): void {
		console.warn(
			`${this._tag} [ops] Tracker for match ${this.matchId} ${summary} — https://www.vlr.gg/${this.matchId}`,
		);
	}
}
