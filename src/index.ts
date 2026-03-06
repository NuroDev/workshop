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
	public onStart(): void | Promise<void> {
		return;
	}

	/**
	 * TODO: Add documentation
	 */
	public onUpdate(): void | Promise<void> {
		return;
	}

	/**
	 * TODO: Add documentation
	 */
	public onComplete(): void | Promise<void> {
		return;
	}

	/**
	 * @deprecated TODO
	 */
	public async run(
		event: WorkflowEvent<MatchTrackerEntrypointParams>,
		step: WorkflowStep,
	): Promise<void> {
		await this.onStart();
		await this.onUpdate();
		await this.onComplete();

		await step.sleep('wait on something', '4 seconds');

		console.log('Completed workflow', event.instanceId);
	}
}
