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
	buildMatchCompleteEmbed,
	buildMatchStartEmbed,
	sendDiscordEmbed,
} from '~/utils/discord';
import {
	type ActiveRoundInfo,
	getActiveRoundInfo,
	handleUpcomingMatch,
	isMatchStale,
	totalRoundsPlayed,
} from '~/utils/match-tracker-helpers';

/**
 * Milliseconds between poll iterations while a match is live
 */
const INTERVAL_MS = 15 * 1000;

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
	| { data: Match; status: 'complete' }
	| { data: null; status: 'max_poll_overrun' }
	| { data: null; status: 'stale' };

interface WorkflowParams {
	matchId: number;
}

/**
 * Mutable state carried across poll iterations
 */
interface PollState {
	delayedCalled: boolean;
	previousRoundCount: number;
	previousStatus: MatchStatus;
	startCalled: boolean;
}

interface HandleUpcomingOptions {
	delayedCalled: boolean;
	match: Match;
	step: WorkflowStep;
	stepName: string;
}

/**
 * Monitors a single VLR.gg match through its full lifecycle and posts Discord
 * notifications on start / complete.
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
			return { data: null, status: 'stale' };
		}

		if (match.status === 'completed') {
			console.debug(`${this._tag} Match already completed`);
			await this._onComplete(step, 'initial', match);
			return { data: match, status: 'complete' };
		}

		const state: PollState = {
			delayedCalled: false,
			previousRoundCount: match.status === 'live' ? totalRoundsPlayed(match) : 0,
			previousStatus: match.status,
			startCalled: false,
		};

		if (match.status === 'upcoming') {
			state.delayedCalled = await this._handleUpcoming({
				delayedCalled: state.delayedCalled,
				match,
				step,
				stepName: 'initial',
			});
			return this._pollLoop(step, matchId, state);
		}

		if (match.status === 'live') {
			console.debug(`${this._tag} Match is already live, starting polling...`);
			await this._onStart(step, 'initial', match);
			state.startCalled = true;
		}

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
			const latest = await step.do(`fetch-${i}`, RETRY_CONFIG, async () =>
				this._fetchMatchDataSoft(matchId),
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

				await step.sleep(`poll-${i}`, INTERVAL_MS);
				continue;
			}

			consecutiveFailures = 0;

			console.debug(
				`${this._tag} Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
			);

			if (isMatchStale(latest, STALE_THRESHOLD_MS)) {
				console.debug(`${this._tag} Poll ${i} — match is stale, cancelling`);
				return { data: null, status: 'stale' };
			}

			if (
				state.previousStatus === 'upcoming' &&
				latest.status === 'live' &&
				!state.startCalled
			) {
				await this._onStart(step, i, latest);
				state.startCalled = true;
				state.previousRoundCount = totalRoundsPlayed(latest);
			}

			if (latest.status === 'completed') {
				console.debug(`${this._tag} Match completed`);
				await this._onComplete(step, i, latest);
				return { data: latest, status: 'complete' };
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

			const currentRoundCount = totalRoundsPlayed(latest);
			if (currentRoundCount > state.previousRoundCount) {
				const activeRound = getActiveRoundInfo(latest);
				console.debug(
					`${this._tag} Round update — ${state.previousRoundCount} → ${currentRoundCount}`,
				);
				if (activeRound) await this._onRoundUpdate(step, i, activeRound);
				state.previousRoundCount = currentRoundCount;
			}

			await step.sleep(`poll-${i}`, INTERVAL_MS);
			state.previousStatus = latest.status;
		}

		console.debug(
			`${this._tag} Reached max poll iterations (${MAX_POLL_ITERATIONS}), ending workflow`,
		);

		return {
			data: null,
			status: 'max_poll_overrun',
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
	 * Fetches and parses the match, throwing on HTTP or parse failure
	 */
	private async _fetchMatchData(matchId: number): Promise<Match> {
		console.debug(`${this._tag} Fetching match`);

		const response = await vlr('/:id', { id: String(matchId) });
		if (!response.ok)
			throw new Error(
				`VLR.gg API error: ${response.status} ${response.statusText}`,
			);

		const html = await response.text();
		console.debug(`${this._tag} Received ${html.length} bytes`);

		const result = parseMatch(html, matchId);
		if (result.isErr()) throw result.error;

		return result.value;
	}

	/**
	 * Like `_fetchMatchData` but swallows errors and returns `null` instead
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

	/**
	 * Posts the match-start embed (with an `@here` ping).
	 */
	private async _onStart(
		step: WorkflowStep,
		stepId: string | number,
		match: Match,
	): Promise<void> {
		await step.do(`hook-start-${stepId}`, async () => {
			console.debug(`${this._tag} Match started`);
			const embed = buildMatchStartEmbed(match);
			await sendDiscordEmbed(env.DISCORD_WEBHOOK_URL, embed, { pingHere: true });
		});
	}

	/**
	 * Posts the match-complete embed (no ping).
	 */
	private async _onComplete(
		step: WorkflowStep,
		stepId: string | number,
		match: Match,
	): Promise<void> {
		await step.do(`hook-complete-${stepId}`, async () => {
			console.debug(`${this._tag} Match complete`);
			const embed = buildMatchCompleteEmbed(match);
			await sendDiscordEmbed(env.DISCORD_WEBHOOK_URL, embed);
		});
	}

	/**
	 * Log-only delayed hook. Fires once when an upcoming match is past its
	 * scheduled start.
	 *
	 * TODO(@ben): wire to a Discord embed once one exists (see plans/roadmap.md).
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
	 * Log-only round-update hook. Fires once per completed round during live play.
	 *
	 * TODO(@ben): wire to a Discord embed once one exists (see plans/roadmap.md).
	 */
	private async _onRoundUpdate(
		step: WorkflowStep,
		stepId: string | number,
		round: ActiveRoundInfo,
	): Promise<void> {
		await step.do(`hook-round-${stepId}`, async () => {
			console.debug(
				`${this._tag} Round update — map ${round.mapNumber}, round ${round.roundNumber}, total ${round.totalRounds}`,
			);
		});
	}
}
