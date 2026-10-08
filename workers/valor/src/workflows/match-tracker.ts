import { parseMatch } from '@vlr-gg/parser';
import type { ParsedMatch as Match } from '@vlr-gg/parser/types';
import { client as vlr } from '@vlr-gg/vlr-client';
import {
	env,
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';

import {
	buildMapMessage,
	buildMatchCompleteMessage,
	buildMatchSummaryMessage,
	createDiscordThread,
	editDiscordMessage,
	sendDiscordMessage,
} from '#utils/discord';
import {
	getMapSlots,
	handleUpcomingMatch,
	isMatchStale,
} from '#utils/match-tracker-helpers';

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
 * Milliseconds after a scheduled start for a live match to be considered stale
 */
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

/**
 * Consecutive soft-fetch failures before the workflow gives up
 */
const MAX_CONSECUTIVE_FAILURES = 5;

/**
 * Retry policy applied to fetches and Discord mutations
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
 * Mutable state carried across poll iterations
 */
interface PollState {
	delayedCalled: boolean;
	mapMessages: Map<number, MessageState>;
	match: Match;
	summary: MessageState | null;
	threadId: string | null;
}

interface MessageState {
	fingerprint: string;
	id: string;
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
			this._notifyOps('went stale before tracking');
			return { data: null, status: 'stale' };
		}

		if (match.status === 'cancelled') {
			console.debug(`${this._tag} Match is cancelled, exiting`);
			this._notifyOps('is cancelled on VLR.gg');
			return { data: match, status: 'cancelled' };
		}

		const state: PollState = {
			delayedCalled: false,
			mapMessages: new Map(),
			match,
			summary: null,
			threadId: null,
		};

		if (match.status === 'completed' || match.status === 'forfeited') {
			await this._reconcile(step, 'initial', state);
			return {
				data: match,
				status: match.status === 'forfeited' ? 'forfeited' : 'complete',
			};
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
		await this._reconcile(step, 'initial', state);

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

			// Some polls omit earlier maps. Retain those snapshots by map number;
			// maps present in the latest response remain authoritative, including corrections.
			const knownMaps = new Map(
				state.match.maps.map((map) => [map.mapNumber, map]),
			);
			for (const map of latest.maps) knownMaps.set(map.mapNumber, map);
			state.match = {
				...latest,
				bestOf: latest.bestOf ?? state.match.bestOf,
				maps: [...knownMaps.values()].sort((a, b) => a.mapNumber - b.mapNumber),
			};

			console.debug(
				`${this._tag} Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
			);

			if (isMatchStale(latest, STALE_THRESHOLD_MS)) {
				console.debug(`${this._tag} Poll ${i} — match is stale, cancelling`);
				this._notifyOps('went stale (live >24h past schedule)');
				return { data: null, status: 'stale' };
			}

			if (latest.status === 'completed' || latest.status === 'forfeited') {
				console.debug(`${this._tag} Match ${latest.status}`);
				await this._reconcile(step, i, state);
				return {
					data: state.match,
					status: latest.status === 'forfeited' ? 'forfeited' : 'complete',
				};
			}

			if (latest.status === 'cancelled') {
				console.debug(`${this._tag} Match cancelled, exiting`);
				if (state.summary) await this._reconcile(step, i, state);
				this._notifyOps('was cancelled on VLR.gg');
				return { data: state.match, status: 'cancelled' };
			}

			if (latest.status === 'upcoming') {
				state.delayedCalled = await this._handleUpcoming({
					delayedCalled: state.delayedCalled,
					match: latest,
					step,
					stepName: String(i),
				});
				continue;
			}

			await this._reconcile(step, i, state);

			await step.sleep(`poll-${i}`, INTERVAL_MS);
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

	private async _reconcile(
		step: WorkflowStep,
		stepId: string | number,
		state: PollState,
	): Promise<void> {
		const { match } = state;
		// Cache renders as well as mutation results so replay reconstructs the same
		// comparisons. Only the volatile Updated timestamp is ignored, not status.
		const rendered = await step.do(`render-${stepId}`, async () => {
			function render(message: ReturnType<typeof buildMatchSummaryMessage>): {
				fingerprint: string;
				message: ReturnType<typeof buildMatchSummaryMessage>;
			} {
				return {
					fingerprint: JSON.stringify(message).replace(
						/Updated <t:\d+:t>/g,
						'Updated',
					),
					message,
				};
			}
			return {
				maps: getMapSlots(match).map((map) => ({
					...render(buildMapMessage(match, map.mapNumber)),
					mapNumber: map.mapNumber,
				})),
				summary: render(buildMatchSummaryMessage(match)),
			};
		});

		if (!state.summary) {
			const id = await step.do(`summary-create-${stepId}`, RETRY_CONFIG, async () =>
				sendDiscordMessage(env.DISCORD_WEBHOOK_URL, rendered.summary.message, {
					pingHere: match.status === 'live',
				}),
			);
			state.summary = { fingerprint: rendered.summary.fingerprint, id };
		} else if (state.summary.fingerprint !== rendered.summary.fingerprint) {
			const { id } = state.summary;
			await step.do(`summary-edit-${stepId}`, RETRY_CONFIG, async () =>
				editDiscordMessage(env.DISCORD_WEBHOOK_URL, id, rendered.summary.message),
			);
			state.summary = { fingerprint: rendered.summary.fingerprint, id };
		}

		if (!state.threadId) {
			const { id } = state.summary;
			state.threadId = await step.do(
				`thread-create-${stepId}`,
				RETRY_CONFIG,
				async () =>
					createDiscordThread(
						env.DISCORD_WEBHOOK_URL,
						env.DISCORD_BOT_TOKEN,
						id,
						`${match.team1.name} vs ${match.team2.name}`,
					),
			);
		}
		const threadId = state.threadId;

		for (const map of rendered.maps) {
			const previous = state.mapMessages.get(map.mapNumber);
			if (!previous) {
				const id = await step.do(
					`map-create-${stepId}-${map.mapNumber}`,
					RETRY_CONFIG,
					async () =>
						sendDiscordMessage(env.DISCORD_WEBHOOK_URL, map.message, {
							threadId,
						}),
				);
				state.mapMessages.set(map.mapNumber, {
					fingerprint: map.fingerprint,
					id,
				});
			} else if (previous.fingerprint !== map.fingerprint) {
				await step.do(
					`map-edit-${stepId}-${map.mapNumber}`,
					RETRY_CONFIG,
					async () =>
						editDiscordMessage(
							env.DISCORD_WEBHOOK_URL,
							previous.id,
							map.message,
							threadId,
						),
				);
				state.mapMessages.set(map.mapNumber, {
					fingerprint: map.fingerprint,
					id: previous.id,
				});
			}
		}

		if (
			match.status === 'completed' ||
			match.status === 'forfeited' ||
			match.status === 'cancelled'
		) {
			await step.do(`final-create-${stepId}`, RETRY_CONFIG, async () =>
				sendDiscordMessage(
					env.DISCORD_WEBHOOK_URL,
					buildMatchCompleteMessage(match),
					{ threadId },
				),
			);
		}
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
