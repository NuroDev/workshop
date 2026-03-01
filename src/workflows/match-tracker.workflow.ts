import type { ParsedMatch, ParsedMatchesItem } from '@valor/parser/types';
import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';
import { fetchMatchDetail } from '~/utils/fetch-match';
import { upsertMatchData } from '~/utils/upsert-match';

interface MatchTrackerWorkflowParams {
	match: ParsedMatchesItem;
}

const MAX_LIFETIME_HOURS = 6;
const POLL_INTERVAL_SECONDS = 30;
const MAX_POLL_ITERATIONS = (MAX_LIFETIME_HOURS * 60 * 60) / POLL_INTERVAL_SECONDS;
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 1 day

const RETRY_CONFIG = {
	retries: {
		backoff: 'exponential' as const,
		delay: '5 seconds' as const,
		limit: 3,
	},
} satisfies WorkflowStepConfig;

type MatchTrackerWorkflowResult =
	| { data: ParsedMatch; status: 'complete' }
	| { data: null; status: 'max_poll_overrun' }
	| { data: null; status: 'skipped' }
	| { data: null; status: 'stale' };

/**
 * Returns `true` if the match is still marked as "live" but its scheduled
 * start time is more than 1 day in the past, indicating stale/unreliable data.
 */
function isMatchStale(match: ParsedMatch): boolean {
	if (match.status !== 'live' || !match.scheduledAt) return false;
	const scheduledTime = new Date(match.scheduledAt).getTime();
	return Date.now() - scheduledTime > STALE_THRESHOLD_MS;
}

export class MatchTrackerWorkflow extends WorkflowEntrypoint<
	Env,
	MatchTrackerWorkflowParams
> {
	async run(
		event: WorkflowEvent<MatchTrackerWorkflowParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerWorkflowResult> {
		const { match } = event.payload;
		const tag = `[MatchTracker:${match.id}]`;

		console.debug(
			`${tag} Starting workflow for ${match.team1.name} vs ${match.team2.name} (status: ${match.status})`,
		);

		const hasTbdTeams =
			match.team1.name?.toLowerCase() === 'tbd' ||
			match.team2.name?.toLowerCase() === 'tbd';
		if (hasTbdTeams) {
			console.debug(`${tag} Match has TBD teams, skipping`);
			return {
				data: null,
				status: 'skipped',
			};
		}

		const matchDetails = await step.do('fetch-initial', RETRY_CONFIG, () =>
			fetchMatchDetail(match.id, match.slug),
		);

		console.debug(
			`${tag} Initial fetch complete — status: ${matchDetails.status}, maps: ${matchDetails.maps.length}`,
		);

		await step.do('upsert-initial', () => upsertMatchData(matchDetails));
		console.debug(`${tag} Initial upsert complete`);

		if (isMatchStale(matchDetails)) {
			console.debug(
				`${tag} Match is stale (live but scheduled >1 day ago), cancelling workflow`,
			);
			return {
				data: null,
				status: 'stale',
			};
		}

		switch (matchDetails.status) {
			case 'upcoming': {
				const hasScheduledStart = !!matchDetails.scheduledAt;
				if (hasScheduledStart) {
					const sleepUntil = new Date(matchDetails.scheduledAt as string);
					const shouldSleepUntilStart = sleepUntil.getTime() > Date.now();
					if (shouldSleepUntilStart) {
						console.debug(
							`${tag} Match is upcoming, sleeping until ${sleepUntil.toISOString()}`,
						);
						await step.sleepUntil('wait-for-start', sleepUntil);
					} else {
						// Scheduled time has passed but match hasn't started (delayed)
						console.debug(
							`${tag} Match delayed past scheduled time, sleeping 5 minutes`,
						);
						await step.sleep('wait-delayed-initial', '5 minutes');
					}
				} else {
					console.debug(
						`${tag} Match is upcoming (no scheduled time), sleeping 5 minutes`,
					);
					await step.sleep('wait-delayed-initial', '5 minutes');
				}
				break;
			}
			case 'live': {
				console.debug(`${tag} Match is already live, starting polling...`);
				break;
			}
			case 'completed': {
				console.debug(`${tag} Match already completed, ending workflow`);
				return {
					data: matchDetails,
					status: 'complete',
				};
			}
		}

		for (let i = 0; i < MAX_POLL_ITERATIONS; i++) {
			const latest = await step.do(`fetch-${i}`, RETRY_CONFIG, () =>
				fetchMatchDetail(match.id, match.slug),
			);

			console.debug(
				`${tag} Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
			);

			await step.do(`upsert-${i}`, () => upsertMatchData(latest));

			if (isMatchStale(latest)) {
				console.debug(
					`${tag} Poll ${i} — match is stale (live but scheduled >1 day ago), cancelling workflow`,
				);
				return {
					data: null,
					status: 'stale',
				};
			}

			const isCompleted = latest.status === 'completed';
			if (isCompleted) {
				console.debug(`${tag} Match completed, ending workflow`);
				return {
					data: latest,
					status: 'complete',
				};
			}

			// If still upcoming (match delayed), wait for scheduled start or poll less frequently
			const isUpcoming = latest.status === 'upcoming';
			if (isUpcoming) {
				const hasScheduledStart = !!latest.scheduledAt;
				if (hasScheduledStart) {
					const sleepUntil = new Date(latest.scheduledAt as string);
					const shouldSleepUntilStart = sleepUntil.getTime() > Date.now();
					if (shouldSleepUntilStart) {
						console.debug(
							`${tag} Match still upcoming, sleeping until ${sleepUntil.toISOString()}`,
						);
						await step.sleepUntil(`wait-for-start-${i}`, sleepUntil);
					} else {
						// Scheduled time has passed but match hasn't started (delayed)
						console.debug(
							`${tag} Match delayed past scheduled time, sleeping 5 minutes`,
						);
						await step.sleep(`wait-delayed-${i}`, '5 minutes');
					}
				} else {
					console.debug(
						`${tag} Match still upcoming (no scheduled time), sleeping 5 minutes`,
					);
					await step.sleep(`wait-delayed-${i}`, '5 minutes');
				}

				// Continue polling instead of returning early
				continue;
			}

			await step.sleep(`poll-${i}`, '30 seconds');
		}

		console.debug(
			`${tag} Reached max poll iterations (${MAX_POLL_ITERATIONS}), ending workflow`,
		);

		return {
			data: null,
			status: 'max_poll_overrun',
		};
	}
}
