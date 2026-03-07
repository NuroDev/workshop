import { ParsedMatch as Match } from '@valor/parser/types';
import type { WorkflowStepConfig } from 'cloudflare:workers';

export interface OnStart {
	onStart(match: Match): void | Promise<void>;
}

export interface OnUpdate {
	onUpdate(match: Match): void | Promise<void>;
}

export interface OnComplete {
	onComplete(match: Match): void | Promise<void>;
}

export type MatchTrackerResult =
	| { data: Match; status: 'complete' }
	| { data: null; status: 'max_poll_overrun' }
	| { data: null; status: 'skipped' }
	| { data: null; status: 'stale' };

export interface MatchTrackerConfig extends WorkflowStepConfig {
	/**
	 * Maximum workflow lifetime in hours before force-stopping.
	 */
	maxLifetime: number;

	/**
	 * Seconds between poll iterations while a match is live.
	 */
	pollInterval: number;

	/**
	 * Milliseconds after which a recently-passed scheduled start time
	 * is still considered "recent" enough to poll immediately.
	 *
	 * @default 30 * 60 * 1000 // 30 minutes
	 */
	recentlyPassedThresholdMs: number;

	/**
	 * Milliseconds after a scheduled start for a live match to be
	 * considered stale/unreliable.
	 *
	 * @default 24 * 60 * 60 * 1000 // 1 day
	 */
	staleThresholdMs: number;
}
