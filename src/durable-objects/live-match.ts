import { DurableObject } from 'cloudflare:workers';
import type { Match } from '@valor/database';
import { extractSlugFromUrl } from '@valor/scraper';
import { Result } from 'better-result';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono/tiny';

import { db, schema } from '~/db';

/**
 * Poll every 30s when the match is actively live.
 */
const ACTIVE_POLL_INTERVAL_MS = 30_000;

/**
 * Stop tracking after this many consecutive errors.
 */
const MAX_CONSECUTIVE_ERRORS = 20;

/**
 * Hard safety net — stop tracking after 24 hours regardless.
 */
const MAX_LIFETIME_MS = 24 * 60 * 60_000;

interface LiveMatchState {
	consecutiveErrors: number;
	lastPollTime: number;
	matchId: Match['id'];
	phase: 'waiting' | 'active' | 'completed';
	pollCount: number;
	scheduledAt: string | null;
	slug: string;
	spawnedAt: number;
}

export class LiveMatch extends DurableObject {
	private async getState(): Promise<LiveMatchState | null> {
		const state = await this.ctx.storage.get<LiveMatchState>('state');
		return state ?? null;
	}

	private async setState(state: LiveMatchState): Promise<void> {
		await this.ctx.storage.put('state', state);
	}

	private extractMatchId(): number | null {
		const name = this.ctx.id.name;
		if (!name) return null;

		const match = name.match(/^match-(\d+)$/);
		return match ? Number(match[1]) : null;
	}

	public async fetch(request: Request): Promise<Response> {
		return new Hono()
			.get('/trigger', async (c) => {
				const existingAlarm = await this.ctx.storage.getAlarm();
				if (!existingAlarm) {
					await this.ctx.storage.setAlarm(Date.now() + 1_000);
				}

				return c.json({
					alarmScheduled: true,
					existingAlarm: existingAlarm
						? new Date(existingAlarm).toISOString()
						: null,
				});
			})
			.get('/status', async (c) => {
				const state = await this.getState();
				return c.json({
					state,
				});
			})
			.fetch(request);
	}

	public async alarm(): Promise<void> {
		let state = await this.getState();

		// Bootstrap: First alarm, no state yet
		if (!state) {
			const matchId = this.extractMatchId();
			if (!matchId) {
				console.error('[LiveMatch] Could not extract matchId from DO name');
				return;
			}

			const [matchRow] = await db
				.select({
					scheduledAt: schema.matches.scheduledAt,
					status: schema.matches.status,
					url: schema.matches.url,
				})
				.from(schema.matches)
				.where(eq(schema.matches.id, matchId))
				.limit(1);
			if (!matchRow) {
				console.error(`[LiveMatch:${matchId}] Match not found in DB`);
				return;
			}

			const slug = extractSlugFromUrl(matchRow.url);
			if (!slug) {
				console.error(
					`[LiveMatch:${matchId}] Could not extract slug from URL: ${matchRow.url}`,
				);
				return;
			}

			state = {
				consecutiveErrors: 0,
				lastPollTime: 0,
				matchId,
				phase: matchRow.status === 'live' ? 'active' : 'waiting',
				pollCount: 0,
				scheduledAt: matchRow.scheduledAt,
				slug,
				spawnedAt: Date.now(),
			};

			await this.setState(state);
			console.info(
				`[LiveMatch:${matchId}] Bootstrapped — phase=${state.phase}, slug=${slug}`,
			);
		}

		const { matchId } = state;
		const prefix = `[LiveMatch:${matchId}]`;

		// Safety net: Stop after 24 hours
		if (Date.now() - state.spawnedAt > MAX_LIFETIME_MS) {
			console.warn(`${prefix} Max lifetime exceeded (24h) — stopping`);
			return;
		}

		try {
			switch (state.phase) {
				case 'waiting':
					await this.handleWaiting(state);
					break;
				case 'active':
					await this.handleActive(state);
					break;
				case 'completed':
					// No more alarms — DO hibernates
					return;
			}

			state.consecutiveErrors = 0;
		} catch (error) {
			state.consecutiveErrors += 1;
			console.error(`${prefix} Error (attempt ${state.consecutiveErrors}):`, error);

			if (state.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
				console.warn(
					`${prefix} ${MAX_CONSECUTIVE_ERRORS} consecutive errors — stopping`,
				);
				await this.setState(state);
				return;
			}

			// Backoff: 30s → 5min → 30min
			const backoff = Math.min(
				ACTIVE_POLL_INTERVAL_MS * 2 ** Math.min(state.consecutiveErrors, 6),
				30 * 60_000,
			);
			await this.setState(state);
			await this.ctx.storage.setAlarm(Date.now() + backoff);
			return;
		}

		await this.setState(state);
	}

	private async handleActive(state: LiveMatchState): Promise<void> {
		const { matchId, slug } = state;
		const prefix = `[LiveMatch:${matchId}]`;

		state.pollCount += 1;
		state.lastPollTime = Date.now();

		// Dispatch scrape workflow (fire-and-forget)
		const workflowResult = await Result.tryPromise(() =>
			this.env.SCRAPE_MATCH_DETAIL.create({
				id: `live-match-${matchId}-${Date.now()}`,
				params: { matchId, slug },
			}),
		);
		if (workflowResult.isErr()) {
			console.error(`${prefix} Failed to dispatch workflow:`, workflowResult.error);
		}

		// Check DB for status (updated by previous workflow cycle)
		const [matchRow] = await db
			.select({ status: schema.matches.status })
			.from(schema.matches)
			.where(eq(schema.matches.id, matchId))
			.limit(1);

		if (matchRow?.status === 'completed') {
			console.info(
				`${prefix} Match completed — poll #${state.pollCount}, stopping`,
			);
			state.phase = 'completed';
			return;
		}

		console.info(
			`${prefix} Poll #${state.pollCount} — status=${matchRow?.status ?? 'unknown'}, next in 30s`,
		);
		await this.ctx.storage.setAlarm(Date.now() + ACTIVE_POLL_INTERVAL_MS);
	}

	private async handleWaiting(state: LiveMatchState): Promise<void> {
		const { matchId } = state;
		const prefix = `[LiveMatch:${matchId}]`;

		// Check DB for current status — match may have gone live early
		const [matchRow] = await db
			.select({ status: schema.matches.status })
			.from(schema.matches)
			.where(eq(schema.matches.id, matchId))
			.limit(1);

		if (matchRow?.status === 'live') {
			console.info(`${prefix} Match is live in DB — transitioning to active`);
			state.phase = 'active';
			await this.handleActive(state);
			return;
		}

		if (matchRow?.status === 'completed') {
			console.info(
				`${prefix} Match already completed in DB — transitioning to completed`,
			);
			state.phase = 'completed';
			return;
		}

		// If scheduledAt is in the future, sleep until then
		if (state.scheduledAt) {
			const scheduledTime = new Date(state.scheduledAt).getTime();
			if (!Number.isNaN(scheduledTime) && scheduledTime > Date.now()) {
				console.info(`${prefix} Waiting until scheduledAt: ${state.scheduledAt}`);
				await this.ctx.storage.setAlarm(scheduledTime);
				return;
			}
		}

		// scheduledAt is past or null — transition to active
		console.info(`${prefix} scheduledAt is past or null — transitioning to active`);
		state.phase = 'active';
		await this.handleActive(state);
	}
}
