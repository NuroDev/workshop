import { ParsedMatch as Match } from '@valor/parser/types';
import type { WorkflowStep, WorkflowStepConfig } from 'cloudflare:workers';

export interface MatchTrackerContext {
	match: Match;
	step: WorkflowStep;
}

export interface MapChangeContext extends MatchTrackerContext {
	previousMapNumber: number;
	currentMapNumber: number;
}

export interface OnInit {
	onInit(ctx: MatchTrackerContext): void | Promise<void>;
}

export interface OnMatchStart {
	onMatchStart(ctx: MatchTrackerContext): void | Promise<void>;
}

export interface OnMatchUpdate {
	onMatchUpdate(ctx: MatchTrackerContext): void | Promise<void>;
}

export interface OnMatchComplete {
	onMatchComplete(ctx: MatchTrackerContext): void | Promise<void>;
}

export interface OnMatchDelayed {
	onMatchDelayed(ctx: MatchTrackerContext): void | Promise<void>;
}

export interface OnMapChange {
	onMapChange(ctx: MapChangeContext): void | Promise<void>;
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
	 * Milliseconds between poll iterations while a match is live.
	 */
	pollIntervalMs: number;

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
