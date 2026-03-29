import { ParsedMatch as Match } from '@valor/parser/types';
import type { WorkflowStep } from 'cloudflare:workers';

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

	// Future: Sleep until start
	if (timeDiff > 0) {
		console.debug(`${tag} Sleeping until ${new Date(scheduledTime).toISOString()}`);
		await step.sleepUntil(`wait-for-start-${stepName}`, new Date(scheduledTime));
		return;
	}

	// Recently passed: skip sleep, poll immediately
	if (-timeDiff <= recentlyPassedMs) {
		console.debug(`${tag} Start time recently passed, polling immediately`);
		return;
	}

	// Long past: truly delayed, slow poll
	console.debug(`${tag} Match delayed past scheduled time, sleeping 5 minutes`);
	await step.sleep(`wait-delayed-${stepName}`, '5 minutes');
}
