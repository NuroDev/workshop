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

type MatchTrackerWorkflowResult =
	| { data: ParsedMatch; status: 'complete' }
	| { data: null; status: 'upcoming' | 'max_poll_overrun' };

interface MatchTrackerWorkflowConfig extends WorkflowStepConfig {
	maxLifetimeHours: number;
	pollIntervalSeconds: number;
}

export class MatchTrackerWorkflow extends WorkflowEntrypoint<
	Env,
	MatchTrackerWorkflowParams
> {
	private config: MatchTrackerWorkflowConfig = {
		maxLifetimeHours: 6,
		pollIntervalSeconds: 30,
		retries: {
			backoff: 'exponential' as const,
			delay: '5 seconds' as const,
			limit: 3,
		},
	};

	private get maxPollIterations() {
		return (this.config.maxLifetimeHours * 60 * 60) / this.config.pollIntervalSeconds;
	}

	private get log() {
		return {
			debug: (tag: string, message: string) => console.debug(`${tag} ${message}`),
			info: (tag: string, message: string) => console.info(`${tag} ${message}`),
			warn: (tag: string, message: string) => console.warn(`${tag} ${message}`),
			error: (tag: string, message: string) => console.error(`${tag} ${message}`),
		};
	}

	async run(
		event: WorkflowEvent<MatchTrackerWorkflowParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerWorkflowResult> {
		const { match } = event.payload;
		const tag = `[MatchTracker:${match.id}]`;

		this.log.debug(
			tag,
			`Starting workflow for ${match.team1.name} vs ${match.team2.name} (status: ${match.status})`,
		);

		const matchDetails = await step.do(
			'fetch-initial',
			{
				retries: this.config.retries,
				timeout: this.config.timeout,
			},
			() => fetchMatchDetail(match.id, match.slug),
		);

		this.log.debug(
			tag,
			`Initial fetch complete — status: ${matchDetails.status}, maps: ${matchDetails.maps.length}`,
		);

		await step.do('upsert-initial', () => upsertMatchData(matchDetails));
		this.log.debug(tag, `Initial upsert complete`);

		const isUpcoming = matchDetails.status === 'upcoming';
		const hasScheduledStart = !!matchDetails.scheduledAt;
		if (isUpcoming && hasScheduledStart) {
			const sleepUntil = new Date(matchDetails.scheduledAt as string);
			const shouldSleepUntilStart = sleepUntil.getTime() > Date.now();
			if (shouldSleepUntilStart) {
				this.log.debug(
					tag,
					`Match is upcoming, sleeping until ${sleepUntil.toISOString()}`,
				);
				await step.sleepUntil('wait-for-start', sleepUntil);
			}
		}

		for (let i = 0; i < this.maxPollIterations; i++) {
			const latest = await step.do(
				`fetch-${i}`,
				{
					retries: this.config.retries,
					timeout: this.config.timeout,
				},
				() => fetchMatchDetail(match.id, match.slug),
			);

			this.log.debug(
				tag,
				`Poll ${i} — status: ${latest.status}, maps: ${latest.maps.length}`,
			);

			await step.do(`upsert-${i}`, () => upsertMatchData(latest));

			if (latest.status === 'completed') {
				this.log.debug(tag, 'Match completed, ending workflow');
				return {
					data: latest,
					status: 'complete',
				};
			}

			// If still upcoming (match delayed), poll less frequently
			const isUpcoming = latest.status === 'upcoming';
			if (isUpcoming) {
				this.log.debug(tag, `Match still upcoming (delayed), sleeping 5 minutes`);
				await step.sleep(`wait-delayed-${i}`, '5 minutes');
				return {
					data: null,
					status: 'upcoming',
				};
			}

			await step.sleep(`poll-${i}`, '30 seconds');
		}

		this.log.debug(
			tag,
			`Reached max poll iterations (${this.maxPollIterations}), ending workflow`,
		);

		return {
			data: null,
			status: 'max_poll_overrun',
		};
	}
}
