import { parseMatch } from '@valor/parser';
import { ParsedMatch as Match } from '@valor/parser/types';
import { client as vlr } from '@valor/vlr-client';
import {
	WorkflowEntrypoint,
	type WorkflowStepConfig,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';

export interface MatchTrackerConfig extends WorkflowStepConfig {
	/**
	 * TODO: Add documentation
	 */
	maxLifetime: number;

	/**
	 * TODO: Add documentation
	 */
	pollInterval: number;
}

const DEFAULT_MATCH_TRACKER_CONFIG = {
	maxLifetime: 6,
	pollInterval: 30,
	retries: {
		backoff: 'exponential',
		delay: '5 seconds',
		limit: 3,
	},
} satisfies MatchTrackerConfig;

interface MatchTrackerEntrypointParams {
	matchId: number;
}

export abstract class MatchTrackerEntrypoint<
	Env = Cloudflare.Env,
> extends WorkflowEntrypoint<Env, MatchTrackerEntrypointParams> {
	public config: Partial<MatchTrackerConfig> = {};
	public matchId: number | null = null;

	/**
	 * TODO: Convert to use `better-result`
	 *
	 * Fetches and parses a match detail page from VLR.gg.
	 *
	 * Throws on fetch or parse failure (workflow step retries handle errors).
	 *
	 * @param matchId - The ID of the match to query
	 *
	 * @returns A parsed match object
	 */
	private async _fetchMatchData(matchId: number): Promise<Match> {
		console.debug(`${this._tag} Fetching match data: ${matchId}`);

		const response = await vlr[':id'][':slug'].$get({
			param: {
				id: String(matchId),
			},
		});

		const html = await response.text();

		console.debug(`${this._tag} Received ${html.length} bytes for match ${matchId}`);

		const result = parseMatch(html, matchId);
		if (result.isErr()) throw result.error;

		return result.value;
	}

	/**
	 * TODO: Add documentation
	 */
	private get _fullConfig(): MatchTrackerConfig {
		return Object.assign({}, DEFAULT_MATCH_TRACKER_CONFIG, this.config);
	}

	/**
	 * TODO: Add documentation
	 */
	private get _maxPollIterations(): number {
		return (this._fullConfig.maxLifetime * 60 * 60) / this._fullConfig.pollInterval;
	}

	/**
	 * TODO: Add documentation
	 */
	private get _retryConfig(): WorkflowStepConfig {
		return {
			retries: this._fullConfig.retries,
			timeout: this._fullConfig.timeout,
		};
	}

	/**
	 * TODO: Add documentation
	 */
	private get _tag(): string {
		return `[MatchTracker:${this.matchId}]`;
	}

	/**
	 * TODO: Add documentation
	 */
	public onStart(
		// oxlint-disable-next-line no-unused-vars
		match: Match,
	): void | Promise<void> {
		return;
	}

	/**
	 * TODO: Add documentation
	 */
	public onUpdate(
		// oxlint-disable-next-line no-unused-vars
		match: Match,
	): void | Promise<void> {
		return;
	}

	/**
	 * TODO: Add documentation
	 */
	public onComplete(
		// oxlint-disable-next-line no-unused-vars
		match: Match,
	): void | Promise<void> {
		return;
	}

	/**
	 * @deprecated TODO
	 */
	public async run(
		event: WorkflowEvent<MatchTrackerEntrypointParams>,
		step: WorkflowStep,
	): Promise<void> {
		this.matchId = event.payload.matchId;

		console.debug(`${this._tag} Starting workflow for match: ${this.matchId}`);

		const match = await step.do(
			'fetch-initial-match-data',
			this._retryConfig,
			async () => this._fetchMatchData(event.payload.matchId),
		);

		console.debug(
			`${this._tag} Initial fetch complete: | Status: ${match.status} | Maps: ${match.maps.length}`,
		);

		// TODO: Add hook to handle initial fetch data

		await this.onStart(match);
		await this.onUpdate(match);
		await this.onComplete(match);

		await step.sleep('wait on something', '4 seconds');

		console.log(`${this._tag} Completed workflow ${event.instanceId}`);
	}
}

export type { Match };
