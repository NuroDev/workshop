import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from '~/db/schema';
import { defineTask, ScheduleController } from '~/utils/scheduled';

/**
 * @todo Add documentation
 */
const handleLiveMatch = defineTask(async (ctx) => {
	const response = await client.matches.$get({
		query: {},
	});
	if (!response.ok) return;

	const html = await response.text();
	const parsed = parseMatchList(html);
	if (parsed.isErr()) return;

	const liveMatches = parsed.value.filter((m) => m.status === 'live');

	for (const match of liveMatches) {
		try {
			await ctx.env.SCRAPE_MATCH_DETAIL.create({
				id: `live-match-${match.id}`,
				params: {
					matchId: match.id,
					slug: match.slug,
				},
			});
		} catch {
			// Workflow with this ID already running — expected
		}
	}

	// Also upsert all matches from the page to keep statuses current
	const db = drizzle(ctx.env.DB, { schema });
	for (const match of parsed.value) {
		await db
			.insert(schema.matches)
			.values({
				id: match.id,
				scheduledAt: match.scheduledAt,
				scoreTeam1: match.scoreTeam1,
				scoreTeam2: match.scoreTeam2,
				status: match.status,
				updatedAt: new Date(),
				url: match.url,
			})
			.onConflictDoUpdate({
				set: {
					scoreTeam1: match.scoreTeam1,
					scoreTeam2: match.scoreTeam2,
					status: match.status,
					updatedAt: new Date(),
				},
				target: schema.matches.id,
			});
	}
});

/**
 * @todo Add documentation
 */
const handleUpcoming = defineTask(async (ctx) => {
	await Promise.all([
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
	]);
});

/**
 * @todo Add documentation
 */
const handleRecent = defineTask(async (ctx) => {
	await Promise.all([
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
	]);
});

/**
 * @todo Add documentation
 */
const handleHalfDay = defineTask(async (ctx) => {
	await Promise.all([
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
	]);
});

/**
 * @todo Add documentation
 */
const handleDaily = defineTask(async (ctx) => {
	await ctx.env.SCRAPE_MATCH_LIST.create({
		id: `results-daily-${Date.now()}`,
		params: {
			startPage: 4,
			endPage: 10,
			type: 'results',
		},
	});
});

/**
 * @todo Add documentation
 */
const handleWeekly = defineTask(async (ctx) => {
	await ctx.env.SCRAPE_EVENTS.create({
		id: `events-weekly-${Date.now()}`,
		params: {
			startPage: 3,
			endPage: 20,
		},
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
	.handler('0 0 * * 0', handleWeekly);
