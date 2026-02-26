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

interface MatchTrackerWorkflowHandlers {
	/**
	 * Called when the workflow starts.
	 *
	 * Fetches the initial match details from VLR.gg and persists them to the database.
	 * This is the first step in the workflow and establishes the baseline match state.
	 *
	 * @param match - The match item from the match list (contains id, slug, teams, status)
	 * @param tag - The logging tag for this workflow instance (e.g., `[MatchTracker:12345]`)
	 * @param step - The Cloudflare Workflow step context for durable execution
	 *
	 * @returns The fully parsed match details from the detail page
	 */
	onWorkflowStart(
		match: ParsedMatchesItem,
		tag: string,
		step: WorkflowStep,
	): Promise<ParsedMatch>;

	/**
	 * Called when the match is scheduled but not yet started.
	 *
	 * If the match has a future `scheduledAt` time, this handler sleeps the workflow
	 * until that time to avoid unnecessary polling. If the match is already live or
	 * has no scheduled time, this is a no-op.
	 *
	 * @param match - The parsed match details (includes `scheduledAt` if available)
	 * @param tag - The logging tag for this workflow instance
	 * @param step - The Cloudflare Workflow step context for durable execution
	 */
	onMatchScheduled(match: ParsedMatch, tag: string, step: WorkflowStep): Promise<void>;

	/**
	 * Called just before the polling loop begins.
	 *
	 * This is the ideal place to send notifications (e.g., webhooks) that a match
	 * is about to start or has just gone live. Called after `onMatchScheduled` has
	 * waited for the scheduled start time (if applicable).
	 *
	 * @param match - The parsed match details at the start of polling
	 * @param tag - The logging tag for this workflow instance
	 * @param step - The Cloudflare Workflow step context for durable execution
	 */
	onMatchStart(match: ParsedMatch, tag: string, step: WorkflowStep): Promise<void>;

	/**
	 * Called during live match polling to perform a single poll iteration.
	 *
	 * Fetches the latest match state from VLR.gg and persists any updates to the
	 * database. This is called repeatedly (every 30 seconds) while the match is live.
	 *
	 * @param match - The original match item (used for id and slug)
	 * @param tag - The logging tag for this workflow instance
	 * @param step - The Cloudflare Workflow step context for durable execution
	 * @param iteration - The current poll iteration number (0-indexed)
	 *
	 * @returns The latest parsed match details
	 */
	onMatchPoll(
		match: ParsedMatchesItem,
		tag: string,
		step: WorkflowStep,
		iteration: number,
	): Promise<ParsedMatch>;

	/**
	 * Called when the match completes successfully.
	 *
	 * Logs the completion and returns a successful workflow result containing
	 * the final match data.
	 *
	 * @param match - The final parsed match details (status will be `completed`)
	 * @param tag - The logging tag for this workflow instance
	 *
	 * @returns A workflow result with `status: 'complete'` and the final match data
	 */
	onMatchComplete(match: ParsedMatch, tag: string): Promise<MatchTrackerWorkflowResult>;

	/**
	 * Called when the match is delayed (still in `upcoming` status during polling).
	 *
	 * This typically happens when a match start time is pushed back. The workflow
	 * will sleep for 5 minutes and then terminate, expecting to be re-triggered
	 * by the next scheduled cron run.
	 *
	 * @param tag - The logging tag for this workflow instance
	 *
	 * @returns A workflow result with `status: 'upcoming'` and no match data
	 */
	onMatchDelayed(tag: string): Promise<MatchTrackerWorkflowResult>;

	/**
	 * Called when the workflow reaches its maximum poll iterations without completion.
	 *
	 * This is a safety mechanism to prevent workflows from running indefinitely.
	 * The max lifetime is 6 hours (720 iterations at 30-second intervals).
	 *
	 * @param tag - The logging tag for this workflow instance
	 *
	 * @returns A workflow result with `status: 'max_poll_overrun'` and no match data
	 */
	onMaxPollOverrun(tag: string): Promise<MatchTrackerWorkflowResult>;
}

interface MatchTrackerWorkflowConfig extends WorkflowStepConfig {
	maxLifetimeHours: number;
	pollIntervalSeconds: number;
}

export class MatchTrackerWorkflow
	extends WorkflowEntrypoint<Env, MatchTrackerWorkflowParams>
	implements MatchTrackerWorkflowHandlers
{
	private config: MatchTrackerWorkflowConfig = {
		maxLifetimeHours: 6,
		pollIntervalSeconds: 30,
		retries: {
			backoff: 'exponential' as const,
			delay: '5 seconds' as const,
			limit: 3,
		},
	};
	private maxPollIterations =
		(this.config.maxLifetimeHours * 60 * 60) / this.config.pollIntervalSeconds;

	private get log() {
		return {
			debug: (tag: string, message: string) => console.debug(`${tag} ${message}`),
			info: (tag: string, message: string) => console.info(`${tag} ${message}`),
			warn: (tag: string, message: string) => console.warn(`${tag} ${message}`),
			error: (tag: string, message: string) => console.error(`${tag} ${message}`),
		};
	}

	async onWorkflowStart(
		match: ParsedMatchesItem,
		tag: string,
		step: WorkflowStep,
	): Promise<ParsedMatch> {
		// Extract values to avoid closure capture issues during workflow replay
		const matchId = match.id;
		const matchSlug = match.slug;

		const matchDetails = await step.do(
			'fetch-initial',
			{
				retries: this.config.retries,
				timeout: this.config.timeout,
			},
			() => fetchMatchDetail(matchId, matchSlug),
		);

		this.log.debug(
			tag,
			`Initial fetch complete — status: ${matchDetails.status}, maps: ${matchDetails.maps.length}`,
		);

		await step.do('upsert-initial', () => upsertMatchData(matchDetails));
		this.log.debug(tag, 'Initial upsert complete');

		return matchDetails;
	}

	async onMatchScheduled(
		match: ParsedMatch,
		tag: string,
		step: WorkflowStep,
	): Promise<void> {
		const isUpcoming = match.status === 'upcoming';
		const hasScheduledStart = !!match.scheduledAt;
		if (!isUpcoming || !hasScheduledStart) return;

		const sleepUntil = new Date(match.scheduledAt as string);
		const shouldSleepUntilStart = sleepUntil.getTime() > Date.now();
		if (!shouldSleepUntilStart) return;

		this.log.debug(
			tag,
			`Match is upcoming, sleeping until ${sleepUntil.toISOString()}`,
		);
		await step.sleepUntil('wait-for-start', sleepUntil);
	}

	async onMatchStart(
		_match: ParsedMatch,
		tag: string,
		_step: WorkflowStep,
	): Promise<void> {
		this.log.info(tag, 'Match starting, beginning poll loop');

		// TODO: Send webhook notification that match is about to start
	}

	async onMatchPoll(
		match: ParsedMatchesItem,
		tag: string,
		step: WorkflowStep,
		iteration: number,
	): Promise<ParsedMatch> {
		// Extract values to avoid closure capture issues during workflow replay
		const matchId = match.id;
		const matchSlug = match.slug;

		const latest = await step.do(
			`fetch-${iteration}`,
			{
				retries: this.config.retries,
				timeout: this.config.timeout,
			},
			() => fetchMatchDetail(matchId, matchSlug),
		);

		this.log.debug(
			tag,
			`Poll ${iteration} — status: ${latest.status}, maps: ${latest.maps.length}`,
		);

		await step.do(`upsert-${iteration}`, () => upsertMatchData(latest));

		return latest;
	}

	async onMatchComplete(
		match: ParsedMatch,
		tag: string,
	): Promise<MatchTrackerWorkflowResult> {
		this.log.debug(tag, 'Match completed, ending workflow');

		// TODO: Send webhook notification that match has completed with the scores

		return {
			data: match,
			status: 'complete',
		};
	}

	async onMatchDelayed(tag: string): Promise<MatchTrackerWorkflowResult> {
		this.log.warn(tag, 'Match still upcoming (delayed), sleeping 5 minutes');

		return {
			data: null,
			status: 'upcoming',
		};
	}

	async onMaxPollOverrun(tag: string): Promise<MatchTrackerWorkflowResult> {
		this.log.warn(
			tag,
			`Reached max poll iterations (${this.maxPollIterations}), ending workflow`,
		);

		return {
			data: null,
			status: 'max_poll_overrun',
		};
	}

	async run(
		event: WorkflowEvent<MatchTrackerWorkflowParams>,
		step: WorkflowStep,
	): Promise<MatchTrackerWorkflowResult> {
		const { match } = event.payload;
		const tag = `[MatchTracker:${match.id}]`;

		this.log.info(
			tag,
			`Starting workflow for ${match.team1.name} vs ${match.team2.name} (status: ${match.status})`,
		);

		const initialMatch = await this.onWorkflowStart(match, tag, step);

		await this.onMatchScheduled(initialMatch, tag, step);

		await this.onMatchStart(initialMatch, tag, step);

		for (let i = 0; i < this.maxPollIterations; i++) {
			const latest = await this.onMatchPoll(match, tag, step, i);

			const isCompleted = latest.status === 'completed';
			if (isCompleted) {
				return await this.onMatchComplete(latest, tag);
			}

			const isUpcoming = latest.status === 'upcoming';
			if (isUpcoming) {
				await step.sleep(`wait-delayed-${i}`, '5 minutes');
				return await this.onMatchDelayed(tag);
			}

			await step.sleep(`poll-${i}`, '30 seconds');
		}

		return await this.onMaxPollOverrun(tag);
	}
}
