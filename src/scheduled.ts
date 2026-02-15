import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { Result } from 'better-result';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from '~/db/schema';
import { defineTask, ScheduleController } from '~/utils/scheduled';

/**
 * @TODO(@nurodev) Add documentation
 */
const handleLiveMatch = defineTask(async (ctx) => {
	const fetchResult = await Result.tryPromise(() => client.matches.$get({ query: {} }));
	if (fetchResult.isErr())
		throw new Error('Failed to fetch match list', {
			cause: fetchResult.error,
		});

	const response = fetchResult.value;
	if (!response.ok) return;

	const html = await response.text();

	const parsed = parseMatchList(html);
	if (parsed.isErr()) return;

	const liveMatches = parsed.value.filter((m) => m.status === 'live');
	for (const match of liveMatches) {
		// Workflow with this ID already running is expected — ignore errors
		await Result.tryPromise(() =>
			ctx.env.SCRAPE_MATCH_DETAIL.create({
				id: `live-match-${match.id}`,
				params: {
					matchId: match.id,
					slug: match.slug,
				},
			}),
		);
	}

	// Also upsert all matches from the page to keep statuses current
	const db = drizzle(ctx.env.DB, { schema });
	for (const match of parsed.value) {
		const upsertResult = await Result.tryPromise(() =>
			db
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
			throw new Error(`Failed to upsert match ${match.id}:`, {
				cause: upsertResult.error,
			});
	}
});

/**
 * @TODO(@nurodev) Add documentation
 */
const handleUpcoming = defineTask(async (ctx) => {
	const result = await Result.tryPromise(() =>
		Promise.all([
			ctx.env.SCRAPE_MATCH_LIST.create({
				id: `upcoming-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
					type: 'upcoming',
				},
			}),
			ctx.env.SCRAPE_EVENTS.create({
				id: `events-frequent-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
				},
			}),
			ctx.env.SCRAPE_NEWS.create({
				id: `news-frequent-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
				},
			}),
		]),
	);
	if (result.isErr())
		throw new Error('Failed to dispatch upcoming workflows:', {
			cause: result.error,
		});
});

/**
 * @TODO(@nurodev) Add documentation
 */
const handleRecent = defineTask(async (ctx) => {
	const result = await Result.tryPromise(() =>
		Promise.all([
			ctx.env.SCRAPE_MATCH_LIST.create({
				id: `results-2h-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 3,
					type: 'results',
				},
			}),
			ctx.env.SCRAPE_EVENTS.create({
				id: `events-2h-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
				},
			}),
		]),
	);
	if (result.isErr())
		throw new Error('Failed to dispatch recent workflows:', {
			cause: result.error,
		});
});

/**
 * @TODO(@nurodev) Add documentation
 */
const handleHalfDay = defineTask(async (ctx) => {
	const result = await Result.tryPromise(() =>
		Promise.all([
			ctx.env.SCRAPE_EVENTS.create({
				id: `events-6h-${Date.now()}`,
				params: {
					startPage: 3,
					endPage: 10,
				},
			}),
			ctx.env.SCRAPE_NEWS.create({
				id: `news-6h-${Date.now()}`,
				params: {
					startPage: 3,
					endPage: 10,
				},
			}),
		]),
	);
	if (result.isErr())
		throw new Error('Failed to dispatch half-day workflows:', {
			cause: result.error,
		});
});

/**
 * @TODO(@nurodev) Add documentation
 */
const handleDaily = defineTask(async (ctx) => {
	const result = await Result.tryPromise(() =>
		ctx.env.SCRAPE_MATCH_LIST.create({
			id: `results-daily-${Date.now()}`,
			params: {
				startPage: 4,
				endPage: 10,
				type: 'results',
			},
		}),
	);
	if (result.isErr())
		throw new Error('Failed to dispatch daily workflow:', {
			cause: result.error,
		});
});

/**
 * @TODO(@nurodev) Add documentation
 */
const handleWeekly = defineTask(async (ctx) => {
	const result = await Result.tryPromise(() =>
		ctx.env.SCRAPE_EVENTS.create({
			id: `events-weekly-${Date.now()}`,
			params: {
				startPage: 3,
				endPage: 20,
			},
		}),
	);
	if (result.isErr())
		throw new Error('Failed to dispatch weekly workflow:', {
			cause: result.error,
		});
});

export const scheduled = new ScheduleController()
	// Every minute: Live match tracking
	.handler('* * * * *', handleLiveMatch)
	// Every 30 min: Upcoming matches, events, news
	.handler('*/30 * * * *', handleUpcoming)
	// Every 2 hours: Recent results + events
	.handler('0 */2 * * *', handleRecent)
	// Every 6 hours: Deeper scrape
	.handler('0 */6 * * *', handleHalfDay)
	// Daily: Deep scrape
	.handler('0 0 * * *', handleDaily)
	// Weekly: All events deep
	.handler('0 0 * * 7', handleWeekly);
