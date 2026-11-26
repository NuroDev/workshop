import { parseMatch } from '@vlr-gg/parser';
import type { MatchStatus, ParsedMatch as Match } from '@vlr-gg/parser/types';
import { client as vlr } from '@vlr-gg/vlr-client';
import type { EventTier } from '@vlr-gg/vlr-client/constants';
import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';

import {
	buildLiveScoreboardMessage,
	buildMapCompleteMessage,
	buildMatchCompleteMessage,
	buildMatchStartMessage,
	buildThreadName,
	buildThreadTags,
	type DiscordPost,
	editDiscordMessage,
	sendDiscordMessage,
	type SendDiscordMessageOptions,
	updateDiscordThread,
} from '#/utils/discord.ts';
import {
	type ActiveRoundInfo,
	getActiveRoundInfo,
	handleUpcomingMatch,
	isMatchStale,
	totalRoundsPlayed,
} from '#/utils/match-tracker-helpers.ts';

const INTERVAL_MS = 30 * 1000;

const RETRY_AFTER_CAP_MS = 5 * 60 * 1000;

const MAX_LIFETIME_HOURS = 6;

const MAX_POLL_ITERATIONS = Math.floor(
	(MAX_LIFETIME_HOURS * 60 * 60 * 1000) / INTERVAL_MS,
);

const MAX_UPCOMING_SLEEP_MS = 30 * 60 * 1000;

const RECENTLY_PASSED_THRESHOLD_MS = 30 * 60 * 1000;

const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

const MAX_CONSECUTIVE_FAILURES = 5;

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

interface WorkflowParams {
	matchId: number;
	/** Discovery tier; absent for trackers dispatched before tier tags existed. */
	tier?: EventTier | null;
}

interface PollState {
	delayedCalled: boolean;
	previousActiveMapNumber: number;
	previousRoundCount: number;
	previousStatus: MatchStatus;
	startCalled: boolean;
	startMessageId: string | null;
	threadId: string | null;
}

interface SoftFetchResult {
	match: Match | null;
	retryAfterMs: number | null;
}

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
 * Monitors a single VLR.gg match and posts its Discord notifications into one
 * forum thread per match.
 *
 * The first post creates the thread; its id comes back in that hook step's
 * cached result, so replays and retries reuse it instead of creating another.
 */
export class MatchTrackerWorkflow extends WorkflowEntrypoint<Env, WorkflowParams> {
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
		this.matchId = matchId;
		this.tier = tier ?? null;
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

		if (match.status === 'completed' || match.status === 'forfeited') {
			console.debug(`${this._tag} Match already ${match.status}`);
			await this._onComplete({ match, state, step, stepId: 'initial' });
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

		if (match.status === 'upcoming') {
			state.delayedCalled = await this._handleUpcoming({
				delayedCalled: state.delayedCalled,
				match,
				step,
				stepName: 'initial',
			});
			return this._pollLoop(step, matchId, state);
		}

		console.debug(`${this._tag} Match is already live, starting polling...`);
		await this._onStart({ match, state, step, stepId: 'initial' });
		state.startCalled = true;

		return this._pollLoop(step, matchId, state);
	}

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
				await this._onStart({ match: latest, state, step, stepId: i });
				state.startCalled = true;
				state.previousActiveMapNumber =
					getActiveRoundInfo(latest)?.mapNumber ?? 0;
				state.previousRoundCount = totalRoundsPlayed(latest);
			}

			if (latest.status === 'completed' || latest.status === 'forfeited') {
				console.debug(`${this._tag} Match ${latest.status}`);
				await this._onComplete({ match: latest, state, step, stepId: i });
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
	 * A legacy cached id points at a channel message outside
	 * the thread, so it is dropped and the scoreboard is not edited.
	 */
	private async _onStart({ match, state, step, stepId }: HookOptions): Promise<void> {
		const post: CachedPost = await this._notify(
			step,
			`hook-start-${stepId}`,
			async () => {
				console.debug(`${this._tag} Match started`);
				return sendDiscordMessage(buildMatchStartMessage(match), {
					...this._threadTarget(match, state),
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
	): Omit<SendDiscordMessageOptions, 'pingHere'> {
		return {
			tagNames: buildThreadTags(match, this.tier),
			threadId: state.threadId,
			threadName: buildThreadName(match),
		};
	}

	private async _onComplete({
		match,
		state,
		step,
		stepId,
	}: HookOptions): Promise<void> {
		const post: CachedPost = await this._notify(
			step,
			`hook-complete-${stepId}`,
			async () => {
				console.debug(`${this._tag} Match complete`);
				return sendDiscordMessage(
					buildMatchCompleteMessage(match),
					this._threadTarget(match, state),
				);
			},
		);
		state.threadId = readPost(post)?.channelId ?? state.threadId;

		const { threadId } = state;
		if (!threadId) return;
		await this._notify(step, `hook-archive-${stepId}`, async () =>
			updateDiscordThread(threadId, {
				archived: true,
				tagNames: buildThreadTags(match, this.tier),
			}),
		);
	}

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
			async () => {
				console.debug(`${this._tag} Map ${mapNumber} complete`);
				const message = buildMapCompleteMessage(match, mapNumber);
				if (!message) return null;

				return sendDiscordMessage(message, this._threadTarget(match, state));
			},
		);
		state.threadId = readPost(post)?.channelId ?? state.threadId;
	}

	private async _notify<T extends Rpc.Serializable<T>>(
		step: WorkflowStep,
		name: string,
		write: () => Promise<T>,
	): Promise<T | null> {
		try {
			return (await step.do(name, RETRY_CONFIG, write)) as T;
		} catch (err) {
			console.error(
				`${this._tag} ${name} failed after retries: ${err instanceof Error ? err.message : String(err)}`,
			);
			return null;
		}
	}

	private _notifyOps(summary: string): void {
		console.warn(
			`${this._tag} [ops] Tracker for match ${this.matchId} ${summary} — https://www.vlr.gg/${this.matchId}`,
		);
	}
}
