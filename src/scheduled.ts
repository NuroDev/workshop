import { Result } from 'better-result';
import { and, eq, gte, lte, or } from 'drizzle-orm';

import { db, schema } from '~/db';
import { defineTask, ScheduleController } from '~/utils/scheduled';

/**
 * Queries for upcoming & live matches, then spawns (or wakes)
 * a per-match `LiveMatch` Durable Object for each one.
 */
const handleLiveMatches = defineTask(async (ctx) => {
	const now = new Date();
	const soon = new Date(now.getTime() + 35 * 60_000);

	const matches = await db
		.select({
			id: schema.matches.id,
		})
		.from(schema.matches)
		.where(
			or(
				and(
					eq(schema.matches.status, 'upcoming'),
					gte(schema.matches.scheduledAt, now.toISOString()),
					lte(schema.matches.scheduledAt, soon.toISOString()),
				),
				eq(schema.matches.status, 'live'),
			),
		);

	console.info(`[scheduled:info] Spawning ${matches.length} match tracker DO(s)`);

	await Promise.all(
		matches.map(async (match) => {
			const stub = ctx.env.LIVE_MATCH.getByName(`match-${match.id}`);
			const promise = stub.fetch(new Request('http://do/trigger'));
			const result = await Result.tryPromise(() => promise);
			if (result.isErr()) {
				console.error(
					`[scheduled:error] Failed to spawn \`LiveMatch\` DO for match ${match.id}:`,
					result.error.message,
				);
			}
		}),
	);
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
	// Every 30 min: Upcoming matches, events, news + spawn live match tracking DOs
	.handler('*/30 * * * *', handleLiveMatches)
	.handler('*/30 * * * *', handleUpcoming)
	// Every 2 hours: Recent results + events
	.handler('0 */2 * * *', handleRecent)
	// Every 6 hours: Deeper scrape
	.handler('0 */6 * * *', handleHalfDay)
	// Daily: Deep scrape
	.handler('0 0 * * *', handleDaily)
	// Weekly: All events deep
	.handler('0 0 * * 7', handleWeekly);
