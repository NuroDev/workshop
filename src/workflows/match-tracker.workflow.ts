import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';
import type { ParsedMatch, ParsedMatchesItem } from '@valor/scraper/types';

import { fetchMatchDetail } from '~/utils/fetch-match';
import { upsertMatchData } from '~/utils/upsert-match';

interface MatchTrackerWorkflowParams {
	match: ParsedMatchesItem;
}

const MAX_LIFETIME_HOURS = 6;
const POLL_INTERVAL_SECONDS = 30;
const MAX_POLL_ITERATIONS = (MAX_LIFETIME_HOURS * 60 * 60) / POLL_INTERVAL_SECONDS;

const RETRY_CONFIG = {
	retries: {
		backoff: 'exponential' as const,
		delay: '5 seconds' as const,
		limit: 3,
	},
} satisfies WorkflowStepConfig;

type MatchTrackerWorkflowResult =
	| { data: ParsedMatch; status: 'complete' }
	| { data: null; status: 'upcoming' | 'max_poll_overrun' };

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

		const matchDetails = await step.do('fetch-initial', RETRY_CONFIG, () =>
			fetchMatchDetail(match.id, match.slug),
		);

		console.debug(
			`${tag} Initial fetch complete — status: ${matchDetails.status}, maps: ${matchDetails.maps.length}`,
		);

		await step.do('upsert-initial', () => upsertMatchData(matchDetails));
		console.debug(`${tag} Initial upsert complete`);

		const isUpcoming = matchDetails.status === 'upcoming';
		const hasScheduledStart = !!matchDetails.scheduledAt;
		if (isUpcoming && hasScheduledStart) {
			const sleepUntil = new Date(matchDetails.scheduledAt as string);
			const shouldSleepUntilStart = sleepUntil.getTime() > Date.now();
			if (shouldSleepUntilStart) {
				console.debug(
					`${tag} Match is upcoming, sleeping until ${sleepUntil.toISOString()}`,
				);
				await step.sleepUntil('wait-for-start', sleepUntil);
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

			if (latest.status === 'completed') {
				console.debug(`${tag} Match completed, ending workflow`);
				return {
					data: latest,
					status: 'complete',
				};
			}

			// If still upcoming (match delayed), poll less frequently
			const isUpcoming = latest.status === 'upcoming';
			if (isUpcoming) {
				console.debug(
					`${tag} Match still upcoming (delayed), sleeping 5 minutes`,
				);
				await step.sleep(`wait-delayed-${i}`, '5 minutes');
				return {
					data: null,
					status: 'upcoming',
				};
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
