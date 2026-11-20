import { parseMatch } from '@vlr-gg/parser';
import type { MatchStatus, ParsedMatch as Match } from '@vlr-gg/parser/types';
import { client as vlr } from '@vlr-gg/vlr-client';
import {
	env,
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';

import {
	buildLiveScoreboardMessage,
	buildMapCompleteMessage,
	buildMatchCompleteMessage,
	buildMatchStartingSoonMessage,
	buildMatchStartMessage,
	buildThreadName,
	createDiscordThread,
	type DiscordChannel,
	editDiscordMessage,
	sendDiscordMessage,
} from '#/utils/discord.ts';
import {
	type ActiveRoundInfo,
	getActiveRoundInfo,
	handleUpcomingMatch,
	isMatchStale,
	totalRoundsPlayed,
} from '#/utils/match-tracker-helpers.ts';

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
 * Maximum workflow lifetime in hours before force-stopping
 */
const MAX_LIFETIME_HOURS = 6;

/**
 * Poll iterations that fit in the max lifetime at the live poll interval
 */
const MAX_POLL_ITERATIONS = Math.floor(
	(MAX_LIFETIME_HOURS * 60 * 60 * 1000) / INTERVAL_MS,
);

/**
 * Maximum duration of a single `sleepUntil` while a match is still upcoming.
 * Sleeps targeting further out are capped to `scheduledAt - this`, after which
 * the workflow slow-polls until the match goes live — letting us catch matches
 * that start earlier than scheduled.
 */
const MAX_UPCOMING_SLEEP_MS = 30 * 60 * 1000;

/**
 * Milliseconds after which a recently-passed scheduled start is still "recent"
 * enough to poll immediately (and below which a delay isn't yet reported).
 */
const RECENTLY_PASSED_THRESHOLD_MS = 30 * 60 * 1000;

/**
 * Milliseconds before the scheduled start at which the match thread opens
 */
const THREAD_LEAD_MS = 15 * 60 * 1000;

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

type MatchTrackerResult =
	| { data: Match; status: 'cancelled' }
	| { data: Match; status: 'complete' }
	| { data: Match; status: 'forfeited' }
	| { data: null; status: 'max_poll_overrun' }
	| { data: null; status: 'stale' };

interface WorkflowParams {
	matchId: number;
}

/**
 * The `@here` starting-soon message posted in the channel and the thread
 * started on it. Either ID is `null` when its request failed, in which case
 * later messages fall back to the channel.
 */
interface MatchThread {
	openingMessageId: string | null;
	threadId: string | null;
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
	thread: MatchThread | null;
}

/**
 * Result of a soft fetch: the parsed match, or `null` plus the upstream
 * `Retry-After` delay (if any) when the fetch failed
 */
interface SoftFetchResult {
	match: Match | null;
	retryAfterMs: number | null;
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
	match: Match;
	state: PollState;
	step: WorkflowStep;
	stepName: string;
}

interface StartOptions {
	match: Match;
	state: PollState;
	step: WorkflowStep;
	stepId: string | number;
}

interface StartHookOptions {
	match: Match;
	step: WorkflowStep;
	stepId: string | number;
	thread: MatchThread;
}

interface CompleteOptions {
	match: Match;
	step: WorkflowStep;
	stepId: string | number;
	threadId: string | null;
}

interface RoundUpdateOptions {
	match: Match;
	round: ActiveRoundInfo;
	startMessageId: string | null;
	step: WorkflowStep;
	stepId: string | number;
	threadId: string | null;
}

interface MapCompleteOptions {
	mapNumber: number;
	match: Match;
	step: WorkflowStep;
	stepId: string | number;
	threadId: string | null;
}

/**
 * Monitors a single VLR.gg match through its full lifecycle. Shortly before the
 * match starts it posts an `@here` starting-soon message in the channel and
 * opens a thread on it; the live scoreboard, map results, and final result are
 * then posted in that thread.
 *
 * Dispatched per match by `MatchDiscoveryWorkflow` via `env.MATCH_TRACKER`.
 * Step IDs are kept unique per iteration (`fetch-${i}` / `poll-${i}` / etc.) so
 * workflow replay stays stable.
 */
export class MatchTrackerWorkflow extends WorkflowEntrypoint<Env, WorkflowParams> {
	public matchId: number | null = null;

	private get _tag(): string {
		return `[MatchTracker:${this.matchId}]`;
	}

	async run(
		event: WorkflowEvent<WorkflowParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerResult> {
		const { matchId } = event.payload;
		this.matchId = matchId;
		console.debug(`${this._tag} Starting workflow`);

		const match = await step.do('fetch-initial', RETRY_CONFIG, async () =>
			this._fetchMatchData(matchId),
		);
		console.debug(
			`${this._tag} Initial fetch complete — status: ${match.status}, maps: ${match.maps.length}`,
		);

		if (isMatchStale(match, STALE_THRESHOLD_MS)) {
			console.debug(`${this._tag} Match is stale, cancelling`);
			this._notifyOps('went stale before tracking');
			return { data: null, status: 'stale' };
		}

		if (match.status === 'completed' || match.status === 'forfeited') {
			console.debug(`${this._tag} Match already ${match.status}`);
			await this._onComplete({ match, step, stepId: 'initial', threadId: null });
			return {
				data: match,
				status: match.status === 'forfeited' ? 'forfeited' : 'complete',
			};
		}

		if (match.status === 'cancelled') {
			console.debug(`${this._tag} Match is cancelled, exiting`);
			this._notifyOps('is cancelled on VLR.gg');
			return { data: match, status: 'cancelled' };
		}

		const state: PollState = {
			delayedCalled: false,
			previousActiveMapNumber:
				match.status === 'live' ? (getActiveRoundInfo(match)?.mapNumber ?? 0) : 0,
			previousRoundCount: match.status === 'live' ? totalRoundsPlayed(match) : 0,
			previousStatus: match.status,
			startCalled: false,
			startMessageId: null,
			thread: null,
		};

		if (match.status === 'upcoming') {
			await this._handleUpcoming({ match, state, step, stepName: 'initial' });
			return this._pollLoop(step, matchId, state);
		}

		console.debug(`${this._tag} Match is already live, starting polling...`);
		await this._start({ match, state, step, stepId: 'initial' });

		return this._pollLoop(step, matchId, state);
	}

	/**
	 * Polls the match until it completes, goes stale, or hits the lifetime /
	 * consecutive-failure caps.
	 */
	private async _pollLoop(
		step: WorkflowStep,
		matchId: number,
		state: PollState,
	): Promise<MatchTrackerResult> {
		let consecutiveFailures = 0;

		for (let i = 0; i < MAX_POLL_ITERATIONS; i++) {
			const { match: latest, retryAfterMs } = await step.do(
				`fetch-${i}`,
				RETRY_CONFIG,
				async () => this._fetchMatchDataSoft(matchId),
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
					this._notifyOps(
						`gave up after ${MAX_CONSECUTIVE_FAILURES} consecutive fetch failures`,
					);
					return { data: null, status: 'max_poll_overrun' };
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

			console.debug(
				`${this._tag} Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
			);

			if (isMatchStale(latest, STALE_THRESHOLD_MS)) {
				console.debug(`${this._tag} Poll ${i} — match is stale, cancelling`);
				this._notifyOps('went stale (live >24h past schedule)');
				return { data: null, status: 'stale' };
			}

			if (
				state.previousStatus === 'upcoming' &&
				latest.status === 'live' &&
				!state.startCalled
			) {
				await this._start({ match: latest, state, step, stepId: i });
				state.previousActiveMapNumber =
					getActiveRoundInfo(latest)?.mapNumber ?? 0;
				state.previousRoundCount = totalRoundsPlayed(latest);
			}

			if (latest.status === 'completed' || latest.status === 'forfeited') {
				console.debug(`${this._tag} Match ${latest.status}`);
				await this._onComplete({
					match: latest,
					step,
					stepId: i,
					threadId: state.thread?.threadId ?? null,
				});
				return {
					data: latest,
					status: latest.status === 'forfeited' ? 'forfeited' : 'complete',
				};
			}

			if (latest.status === 'cancelled') {
				console.debug(`${this._tag} Match cancelled, exiting`);
				this._notifyOps('was cancelled on VLR.gg');
				return { data: latest, status: 'cancelled' };
			}

			if (latest.status === 'upcoming') {
				await this._handleUpcoming({
					match: latest,
					state,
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
					step,
					stepId: i,
					threadId: state.thread?.threadId ?? null,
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
						startMessageId: state.startMessageId,
						step,
						stepId: i,
						threadId: state.thread?.threadId ?? null,
					});
				state.previousRoundCount = currentRoundCount;
			}

			await step.sleep(`poll-${i}`, INTERVAL_MS);
			state.previousStatus = latest.status;
		}

		console.debug(
			`${this._tag} Reached max poll iterations (${MAX_POLL_ITERATIONS}), ending workflow`,
		);
		this._notifyOps(
			`hit the ${MAX_LIFETIME_HOURS}h lifetime cap while still tracking`,
		);

		return {
			data: null,
			status: 'max_poll_overrun',
		};
	}

	/**
	 * Opens the match thread once the scheduled start is within
	 * {@link THREAD_LEAD_MS}, fires the (log-only) delayed hook when an upcoming
	 * match is past its scheduled start, then sleeps via the smart
	 * upcoming-match strategy. Updates `state.thread` and `state.delayedCalled`.
	 */
	private async _handleUpcoming({
		match,
		state,
		step,
		stepName,
	}: HandleUpcomingOptions): Promise<void> {
		if (state.thread === null) {
			const threadDue = await step.do(`check-thread-${stepName}`, async () =>
				Boolean(
					match.scheduledAt &&
					new Date(match.scheduledAt).getTime() - Date.now() <= THREAD_LEAD_MS,
				),
			);
			if (threadDue) state.thread = await this._onThreadOpen(step, stepName, match);
		}

		const shouldFireDelayed = await step.do(`check-delayed-${stepName}`, async () =>
			Boolean(
				match.scheduledAt &&
				Date.now() - new Date(match.scheduledAt).getTime() >
					RECENTLY_PASSED_THRESHOLD_MS,
			),
		);

		if (!state.delayedCalled && shouldFireDelayed) {
			await this._onDelayed(step, stepName, match);
			state.delayedCalled = true;
		}

		await handleUpcomingMatch({
			maxUpcomingSleepMs: MAX_UPCOMING_SLEEP_MS,
			recentlyPassedMs: RECENTLY_PASSED_THRESHOLD_MS,
			scheduledAt: match.scheduledAt,
			step,
			stepName,
			tag: this._tag,
		});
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
			return { match: await this._fetchMatchData(matchId), retryAfterMs: null };
		} catch (err) {
			console.warn(
				`${this._tag} Fetch failed (will retry next poll): ${err instanceof Error ? err.message : String(err)}`,
			);
			return {
				match: null,
				retryAfterMs: err instanceof VlrHttpError ? err.retryAfterMs : null,
			};
		}
	}

	/**
	 * Resolves the bot's target: the match thread when one exists, otherwise the
	 * configured channel.
	 */
	private _channel(threadId: string | null = null): DiscordChannel {
		return {
			id: threadId ?? env.DISCORD_CHANNEL_ID,
			token: env.DISCORD_BOT_TOKEN,
		};
	}

	/**
	 * Opens the match thread if it isn't open yet (early starts, or matches
	 * first seen live), then posts the start message in it.
	 */
	private async _start({ match, state, step, stepId }: StartOptions): Promise<void> {
		state.thread ??= await this._onThreadOpen(step, stepId, match);
		state.startMessageId = await this._onStart({
			match,
			step,
			stepId,
			thread: state.thread,
		});
		state.startCalled = true;
	}

	/**
	 * Posts the starting-soon component message (with an `@here` ping) in the
	 * channel and starts the match thread on it. Each request is its own step so
	 * a retried thread request never re-posts the ping.
	 */
	private async _onThreadOpen(
		step: WorkflowStep,
		stepId: string | number,
		match: Match,
	): Promise<MatchThread> {
		const openingMessageId = await step.do(`hook-opening-${stepId}`, async () => {
			console.debug(`${this._tag} Match starting soon, opening thread`);
			return sendDiscordMessage(
				this._channel(),
				buildMatchStartingSoonMessage(match),
				{
					pingHere: true,
				},
			);
		});
		if (!openingMessageId) return { openingMessageId, threadId: null };

		const threadId = await step.do(`hook-thread-${stepId}`, async () =>
			createDiscordThread(
				this._channel(),
				openingMessageId,
				buildThreadName(match),
			),
		);
		return { openingMessageId, threadId };
	}

	/**
	 * Posts the match-start component message in the match thread. It pings
	 * `@here` only when the starting-soon message (which carries the ping)
	 * failed to post.
	 *
	 * @returns The Discord message id, used to edit the components in place as
	 * the match progresses, or `null` when the send failed.
	 */
	private async _onStart({
		match,
		step,
		stepId,
		thread,
	}: StartHookOptions): Promise<string | null> {
		return step.do(`hook-start-${stepId}`, async () => {
			console.debug(`${this._tag} Match started`);
			const message = buildMatchStartMessage(match);
			return sendDiscordMessage(this._channel(thread.threadId), message, {
				pingHere: thread.openingMessageId === null,
			});
		});
	}

	/**
	 * Posts the match-complete component message (no ping) in the match
	 * thread, or the channel when there is no thread.
	 */
	private async _onComplete({
		match,
		step,
		stepId,
		threadId,
	}: CompleteOptions): Promise<void> {
		await step.do(`hook-complete-${stepId}`, async () => {
			console.debug(`${this._tag} Match complete`);
			const message = buildMatchCompleteMessage(match);
			await sendDiscordMessage(this._channel(threadId), message);
		});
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
		startMessageId,
		step,
		stepId,
		threadId,
	}: RoundUpdateOptions): Promise<void> {
		await step.do(`hook-round-${stepId}`, async () => {
			console.debug(
				`${this._tag} Round update — map ${round.mapNumber}, round ${round.roundNumber}, total ${round.totalRounds}`,
			);
			if (!startMessageId) return;

			const message = buildLiveScoreboardMessage(match, round);
			await editDiscordMessage(this._channel(threadId), startMessageId, message);
		});
	}

	/**
	 * Posts the map-complete component message in the match thread when a
	 * mid-series map finishes (no ping). The final map is covered by the
	 * match-complete message instead.
	 */
	private async _onMapComplete({
		mapNumber,
		match,
		step,
		stepId,
		threadId,
	}: MapCompleteOptions): Promise<void> {
		await step.do(`hook-map-${stepId}`, async () => {
			console.debug(`${this._tag} Map ${mapNumber} complete`);
			const message = buildMapCompleteMessage(match, mapNumber);
			if (!message) return;

			await sendDiscordMessage(this._channel(threadId), message);
		});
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
