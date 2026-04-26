import type { ParsedMatch as Match } from '@valor/parser/types';
import type { WorkflowStep } from 'cloudflare:workers';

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
 * Handles sleep logic for upcoming matches based on their scheduled time.
 * - Future: sleeps until the scheduled start time
 * - Recently passed (<= threshold): skips sleep, polls immediately
 * - Long past or no scheduled time: sleeps 5 minutes (slow poll)
 */
export async function handleUpcomingMatch(
	step: WorkflowStep,
	stepName: string,
	scheduledAt: string | undefined,
	tag: string,
	recentlyPassedMs: number,
): Promise<void> {
	if (!scheduledAt) {
		console.debug(`${tag} No scheduled time, sleeping 5 minutes`);
		await step.sleep(`wait-delayed-${stepName}`, '5 minutes');
		return;
	}

	const scheduledTime = new Date(scheduledAt).getTime();
	const timeDiff = scheduledTime - Date.now();

	if (timeDiff > 0) {
		console.debug(`${tag} Sleeping until ${new Date(scheduledTime).toISOString()}`);
		await step.sleepUntil(`wait-for-start-${stepName}`, new Date(scheduledTime));
		return;
	}

	if (-timeDiff <= recentlyPassedMs) {
		console.debug(`${tag} Start time recently passed, polling immediately`);
		return;
	}

	console.debug(`${tag} Match delayed past scheduled time, sleeping 5 minutes`);
	await step.sleep(`wait-delayed-${stepName}`, '5 minutes');
}
