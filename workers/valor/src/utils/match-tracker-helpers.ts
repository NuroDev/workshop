import type { ParsedMatch as Match, ParsedMatchMap } from '@vlr-gg/parser/types';
import type { WorkflowStep } from 'cloudflare:workers';

const SLOW_POLL_MS = 5 * 60 * 1000; // 5 mins

/** Fills advertised map slots without guessing a format when bestOf is absent. */
export function getMapSlots(match: Match): Array<ParsedMatchMap> {
	const maps = new Map(match.maps.map((map) => [map.mapNumber, map]));
	for (let mapNumber = 1; mapNumber <= (match.bestOf ?? 0); mapNumber++) {
		if (!maps.has(mapNumber))
			maps.set(mapNumber, {
				duration: null,
				mapNumber,
				playerStats: [],
				rounds: [],
				team1Score: {},
				team2Score: {},
			});
	}
	return [...maps.values()].sort((a, b) => a.mapNumber - b.mapNumber);
}

export type MapStatus = 'waiting' | 'live' | 'complete' | 'not-played' | 'interrupted';

/** Derives map progress from played rounds, winning scores and series lifecycle. */
export function getMapStatus(match: Match, mapNumber: number): MapStatus {
	const map = match.maps.find((candidate) => candidate.mapNumber === mapNumber);
	const team1 = map?.team1Score.total ?? 0;
	const team2 = map?.team2Score.total ?? 0;
	const played = team1 + team2 > 0 || (map?.rounds.length ?? 0) > 0;
	const terminal = ['completed', 'forfeited', 'cancelled'].includes(match.status);
	if (!played) return terminal ? 'not-played' : 'waiting';
	// Overtime requires a two-round lead; reaching 13 alone is not a win.
	const won = Math.max(team1, team2) >= 13 && Math.abs(team1 - team2) >= 2;
	const laterMapPlayed = match.maps.some(
		(candidate) =>
			candidate.mapNumber > mapNumber &&
			((candidate.team1Score.total ?? 0) + (candidate.team2Score.total ?? 0) > 0 ||
				candidate.rounds.length > 0),
	);
	if (won || laterMapPlayed || match.status === 'completed') return 'complete';
	return terminal ? 'interrupted' : 'live';
}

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

type WaitDecision =
	| { kind: 'skip'; reason: string }
	| { kind: 'sleep'; ms: number; reason: string }
	| { kind: 'sleep-until'; reason: string; until: number };

interface HandleUpcomingMatchOptions {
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
 * - Recently passed (<= threshold): skips sleep, polls immediately
 * - Long past or no scheduled time: sleeps 5 minutes (slow poll)
 *
 * The branch decision is captured inside a `step.do` so it is stable across
 * workflow replays — otherwise `Date.now()` changing between replays could
 * route the same logical wait through different step IDs (e.g.
 * `wait-for-start-X` on first run, `wait-delayed-X` on replay), which CF
 * auto-suffixes and re-runs as a brand-new sleep.
 */
export async function handleUpcomingMatch({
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
					kind: 'skip',
					reason: 'start time recently passed',
				};

			return {
				kind: 'sleep',
				ms: SLOW_POLL_MS,
				reason: 'delayed past scheduled time',
			};
		},
	);

	if (decision.kind === 'skip') {
		console.debug(`${tag} ${decision.reason}, polling immediately`);
		return;
	}

	if (decision.kind === 'sleep-until') {
		console.debug(
			`${tag} Sleeping until ${new Date(decision.until).toISOString()} (${decision.reason})`,
		);
		await step.sleepUntil(`wait-${stepName}`, new Date(decision.until));
		return;
	}

	console.debug(`${tag} Sleeping 5 minutes (${decision.reason})`);
	await step.sleep(`wait-${stepName}`, decision.ms);
}
