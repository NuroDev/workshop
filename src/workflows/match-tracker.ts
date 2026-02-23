import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
	type WorkflowStepConfig,
} from 'cloudflare:workers';
import type { ParsedMatchesItem } from '@valor/scraper/types';
import { drizzle } from 'drizzle-orm/d1';

import { schema } from '~/db';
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

export class MatchTrackerWorkflow extends WorkflowEntrypoint<
	Env,
	MatchTrackerWorkflowParams
> {
	async run(
		event: WorkflowEvent<MatchTrackerWorkflowParams>,
		step: WorkflowStep,
	): Promise<void> {
		const db = drizzle(this.env.DB, { schema });
		const { match } = event.payload;

		const matchDetails = await step.do('fetch-initial', RETRY_CONFIG, () =>
			fetchMatchDetail(match.id, match.slug),
		);

		await step.do('upsert-initial', () => upsertMatchData(db, matchDetails));

		if (matchDetails.status === 'upcoming' && matchDetails.scheduledAt) {
			const sleepUntil = new Date(matchDetails.scheduledAt);
			if (sleepUntil.getTime() > Date.now()) {
				await step.sleepUntil('wait-for-start', sleepUntil);
			}
		}

		for (let i = 0; i < MAX_POLL_ITERATIONS; i++) {
			const latest = await step.do(`fetch-${i}`, RETRY_CONFIG, () =>
				fetchMatchDetail(match.id, match.slug),
			);

			await step.do(`upsert-${i}`, () => upsertMatchData(db, latest));

			if (latest.status === 'completed') return;

			// If still upcoming (match delayed), poll less frequently
			if (latest.status === 'upcoming') {
				await step.sleep(`wait-delayed-${i}`, '5 minutes');
				return;
			}

			await step.sleep(`poll-${i}`, '30 seconds');
		}
	}
}
