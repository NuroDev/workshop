import type { ParsedMatch as Match } from '@vlr-gg/parser/types';
import type { WorkflowStep } from 'cloudflare:workers';

const SLOW_POLL_MS = 5 * 60 * 1000; // 5 mins

/**
 * Total rounds played across every map in the series.
 *
 * Monotonically increases as the match progresses, so a strict
 * increase between polls indicates a new round has finished.
 */
export function totalRoundsPlayed(match: Match): number {
	let total = 0;
	for (const map of match.maps) {
		total += map.team1Score.total ?? 0;
		total += map.team2Score.total ?? 0;
	}

	return total;
}

/**
 * Information about the currently active map and round in a series.
 */
export interface ActiveRoundInfo {
	/**
	 * 1-based map number that's currently being played.
	 */
	mapNumber: number;

	/**
	 * 1-based round number on the active map.
	 */
	roundNumber: number;

	/**
	 * Total rounds played across the entire series.
	 */
	totalRounds: number;
}

/**
 * Returns the active map's round-progress info, or `null` if no
 * map has any score data yet.
 *
 * The active map is the highest-numbered map with at least one
 * recorded round; round number on that map is `team1.total + team2.total`.
 */
export function getActiveRoundInfo(match: Match): ActiveRoundInfo | null {
	let active: ActiveRoundInfo | null = null;
	let totalRounds = 0;
	for (const map of match.maps) {
		const team1 = map.team1Score.total ?? 0;
		const team2 = map.team2Score.total ?? 0;
		const mapRounds = team1 + team2;
		totalRounds += mapRounds;

		if (mapRounds > 0 && (active === null || map.mapNumber > active.mapNumber)) {
			active = {
				mapNumber: map.mapNumber,
				roundNumber: mapRounds,
				totalRounds: 0,
			};
		}
	}

	if (active === null) return null;

	return {
		...active,
		totalRounds,
	};
}

/**
 * Returns `true` if the match is still marked as "live" but its scheduled
 * start time is more than the stale threshold in the past.
 */
export function isMatchStale(match: Match, thresholdMs: number): boolean {
	if (match.status !== 'live' || !match.scheduledAt) return false;
	const scheduledTime = new Date(match.scheduledAt).getTime();
	return Date.now() - scheduledTime > thresholdMs;
}

/**
 * A `wait-decision-*` step's cached result. `skip` comes only from instances
 * started before recently-passed starts slept at the live cadence.
 */
type WaitDecision =
	| { kind: 'skip'; reason: string }
	| { kind: 'sleep'; ms: number; reason: string }
	| { kind: 'sleep-until'; reason: string; until: number };

interface HandleUpcomingMatchOptions {
	livePollMs: number;
	maxUpcomingSleepMs: number;
	recentlyPassedMs: number;
	scheduledAt: string | undefined;
	step: WorkflowStep;
	stepName: string;
	tag: string;
}

/**
 * Handles sleep logic for upcoming matches based on their scheduled time.
 * - Far future (> cap): sleeps until `scheduledAt - maxUpcomingSleepMs`,
 *   leaving a slow-poll window before the scheduled start to catch early
 *   starts (e.g. when a preceding match finishes ahead of schedule).
 * - Inside cap window (0 < timeDiff <= cap): sleeps 5 minutes (slow poll)
 * - Recently passed (<= threshold): sleeps `livePollMs`, polling at the live cadence
 * - Long past or no scheduled time: sleeps 5 minutes (slow poll)
 *
 * The branch decision is captured inside a `step.do` so it is stable across
 * workflow replays — otherwise `Date.now()` changing between replays could
 * route the same logical wait through different step IDs (e.g.
 * `wait-for-start-X` on first run, `wait-delayed-X` on replay), which CF
 * auto-suffixes and re-runs as a brand-new sleep.
 */
export async function handleUpcomingMatch({
	livePollMs,
	maxUpcomingSleepMs,
	recentlyPassedMs,
	scheduledAt,
	step,
	stepName,
	tag,
}: HandleUpcomingMatchOptions): Promise<void> {
	const decision = await step.do(
		`wait-decision-${stepName}`,
		async (): Promise<WaitDecision> => {
			if (!scheduledAt)
				return {
					kind: 'sleep',
					ms: SLOW_POLL_MS,
					reason: 'no scheduled time',
				};

			const scheduledTime = new Date(scheduledAt).getTime();
			const timeDiff = scheduledTime - Date.now();

			if (timeDiff > maxUpcomingSleepMs)
				return {
					kind: 'sleep-until',
					reason: 'future start (capped)',
					until: scheduledTime - maxUpcomingSleepMs,
				};

			if (timeDiff > 0)
				return {
					kind: 'sleep',
					ms: SLOW_POLL_MS,
					reason: 'inside cap window, slow-polling for early start',
				};

			if (-timeDiff <= recentlyPassedMs)
				return {
					kind: 'sleep',
					ms: livePollMs,
					reason: 'start time recently passed',
				};

			return {
				kind: 'sleep',
				ms: SLOW_POLL_MS,
				reason: 'delayed past scheduled time',
			};
		},
	);

	if (decision.kind === 'skip') return;

	if (decision.kind === 'sleep-until') {
		console.debug(
			`${tag} Sleeping until ${new Date(decision.until).toISOString()} (${decision.reason})`,
		);
		await step.sleepUntil(`wait-${stepName}`, new Date(decision.until));
		return;
	}

	console.debug(`${tag} Sleeping ${decision.ms / 1000}s (${decision.reason})`);
	await step.sleep(`wait-${stepName}`, decision.ms);
}
