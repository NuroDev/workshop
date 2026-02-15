import { Result } from 'better-result';

import { defineTask, ScheduleController } from '~/utils/scheduled';

/**
 * Pings the LiveMatchTracker Durable Object to ensure it is alive
 * and has an alarm scheduled. Acts as a safety net — if the DO ever
 * stops (hibernation, error), this 30-min cron restarts it.
 */
const handleWakeLiveTracker = defineTask(async (ctx) => {
	const stub = ctx.env.LIVE_MATCH_TRACKER.getByName('singleton');
	const result = await Result.tryPromise(() =>
		stub.fetch(new Request('http://do/trigger')),
	);
	if (result.isErr())
		throw new Error('Failed to wake LiveMatchTracker DO', {
			cause: result.error,
		});

	if (!result.value.ok)
		throw new Error(`LiveMatchTracker DO returned HTTP ${result.value.status}`);

	console.info('[scheduled] LiveMatchTracker DO is alive');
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
	// Every 30 min: Upcoming matches, events, news + wake live tracker DO
	.handler('*/30 * * * *', handleWakeLiveTracker)
	.handler('*/30 * * * *', handleUpcoming)
	// Every 2 hours: Recent results + events
	.handler('0 */2 * * *', handleRecent)
	// Every 6 hours: Deeper scrape
	.handler('0 */6 * * *', handleHalfDay)
	// Daily: Deep scrape
	.handler('0 0 * * *', handleDaily)
	// Weekly: All events deep
	.handler('0 0 * * 7', handleWeekly);
