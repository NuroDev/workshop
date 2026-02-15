import { DurableObject } from 'cloudflare:workers';
import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { Result } from 'better-result';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from '~/db/schema';

/**
 * Poll every 30s when live matches are active.
 */
const LIVE_INTERVAL_MS = 30_000;

/**
 * Poll every 5 minutes when no live matches are detected.
 */
const IDLE_INTERVAL_MS = 5 * 60_000;

/**
 * Switch to idle interval after this many consecutive errors.
 */
const MAX_CONSECUTIVE_ERRORS = 5;

interface TrackerState {
	consecutiveErrors: number;
	lastPollTime: number;
	trackedMatchIds: Array<number>;
}

const DEFAULT_STATE = {
	consecutiveErrors: 0,
	lastPollTime: 0,
	trackedMatchIds: [],
} satisfies TrackerState;

export class LiveMatchTracker extends DurableObject<Env> {
	private db = drizzle(this.env.DB, { schema });

	private async getState(): Promise<TrackerState> {
		const stored = await this.ctx.storage.get<TrackerState>('state');
		return stored ?? DEFAULT_STATE;
	}

	private async setState(state: TrackerState): Promise<void> {
		await this.ctx.storage.put('state', state);
	}

	private async scheduleNextAlarm(hasLiveMatches: boolean): Promise<void> {
		const interval = hasLiveMatches ? LIVE_INTERVAL_MS : IDLE_INTERVAL_MS;
		await this.ctx.storage.setAlarm(Date.now() + interval);
	}

	/**
	 * HTTP handler — allows external callers (cron safety net) to
	 * ensure the DO is alive and has an alarm scheduled.
	 */
	public async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);

		if (url.pathname === '/trigger') {
			const existingAlarm = await this.ctx.storage.getAlarm();
			if (!existingAlarm) {
				// No alarm scheduled — kick off polling immediately
				await this.ctx.storage.setAlarm(Date.now() + 1_000);
			}

			return Response.json({
				alarmScheduled: true,
				existingAlarm: existingAlarm
					? new Date(existingAlarm).toISOString()
					: null,
			});
		}

		return new Response('Not Found', { status: 404 });
	}

	/**
	 * Alarm handler — runs at the scheduled interval, polls for live
	 * matches, dispatches workflows, and schedules the next alarm.
	 */
	public async alarm(): Promise<void> {
		const state = await this.getState();
		let hasLiveMatches = false;

		try {
			hasLiveMatches = await this.pollLiveMatches(state);

			state.consecutiveErrors = 0;
			state.lastPollTime = Date.now();
		} catch (error) {
			state.consecutiveErrors += 1;
			console.error(
				`[LiveMatchTracker] Poll failed (attempt ${state.consecutiveErrors}):`,
				error,
			);

			// After too many errors, fall back to idle interval
			if (state.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
				console.warn(
					`[LiveMatchTracker] ${MAX_CONSECUTIVE_ERRORS} consecutive errors — falling back to idle interval`,
				);
				hasLiveMatches = false;
			}
		}

		await this.setState(state);
		await this.scheduleNextAlarm(hasLiveMatches);
	}

	/**
	 * Fetches the VLR.gg match list, dispatches detail-scrape workflows
	 * for live matches, and upserts all match statuses to the database.
	 *
	 * @returns `true` if live matches were found, `false` otherwise
	 */
	private async pollLiveMatches(state: TrackerState): Promise<boolean> {
		const response = await client.matches.$get({ query: {} });
		if (!response.ok) {
			throw new Error(`VLR.gg match list returned HTTP ${response.status}`);
		}

		const html = await response.text();

		const parsed = parseMatchList(html);
		if (parsed.isErr())
			throw new Error('Failed to parse match list', {
				cause: parsed.error,
			});

		const liveMatches = parsed.value.filter((match) => match.status === 'live');

		// Dispatch scrape-match-detail workflows for each live match
		for (const match of liveMatches) {
			const workflowResult = await Result.tryPromise(() =>
				this.env.SCRAPE_MATCH_DETAIL.create({
					id: `live-match-${match.id}-${Date.now()}`,
					params: {
						matchId: match.id,
						slug: match.slug,
					},
				}),
			);
			if (workflowResult.isErr())
				console.error(
					`[LiveMatchTracker] Failed to create workflow for match ${match.id}:`,
					workflowResult.error,
				);
		}

		// Upsert all matches from the page to keep statuses current
		for (const match of parsed.value) {
			const upsertResult = await Result.tryPromise(() =>
				this.db
					.insert(schema.matches)
					.values({
						id: match.id,
						scoreTeam1: match.team1.score,
						scoreTeam2: match.team2.score,
						status: match.status,
						updatedAt: new Date(),
						url: match.url,
					})
					.onConflictDoUpdate({
						set: {
							scoreTeam1: match.team1.score,
							scoreTeam2: match.team2.score,
							status: match.status,
							updatedAt: new Date(),
						},
						target: schema.matches.id,
					}),
			);
			if (upsertResult.isErr())
				console.error(
					`[LiveMatchTracker] Failed to upsert match ${match.id}:`,
					upsertResult.error,
				);
		}

		state.trackedMatchIds = liveMatches.map((match) => match.id);

		console.info(
			`[LiveMatchTracker] Poll complete — ${liveMatches.length} live match(es), ${parsed.value.length} total`,
		);

		return liveMatches.length > 0;
	}
}
