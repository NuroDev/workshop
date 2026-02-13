import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from '~/db/schema';

/**
 * @todo Add documentation
 */
export async function handleScheduled(
	event: ScheduledController,
	env: Env,
): Promise<void> {
	switch (event.cron) {
		// Every minute: live match tracking
		case '* * * * *':
			await trackLiveMatches(env);
			break;

		// Every 30 min: upcoming matches, events, news
		case '*/30 * * * *':
			await env.SCRAPE_MATCH_LIST.create({
				id: `upcoming-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
					type: 'upcoming',
				},
			});
			await env.SCRAPE_EVENTS.create({
				id: `events-frequent-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
				},
			});
			await env.SCRAPE_NEWS.create({
				id: `news-frequent-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
				},
			});
			break;

		// Every 2 hours: recent results + events
		case '0 */2 * * *':
			await env.SCRAPE_MATCH_LIST.create({
				id: `results-2h-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 3,
					type: 'results',
				},
			});
			await env.SCRAPE_EVENTS.create({
				id: `events-2h-${Date.now()}`,
				params: {
					startPage: 1,
					endPage: 2,
				},
			});
			break;

		// Every 6 hours: deeper scrape
		case '0 */6 * * *':
			await env.SCRAPE_EVENTS.create({
				id: `events-6h-${Date.now()}`,
				params: {
					startPage: 3,
					endPage: 10,
				},
			});
			await env.SCRAPE_NEWS.create({
				id: `news-6h-${Date.now()}`,
				params: {
					startPage: 3,
					endPage: 10,
				},
			});
			break;

		// Daily: deep scrape
		case '0 0 * * *':
			await env.SCRAPE_MATCH_LIST.create({
				id: `results-daily-${Date.now()}`,
				params: {
					startPage: 4,
					endPage: 10,
					type: 'results',
				},
			});
			break;

		// Weekly: all events deep
		case '0 0 * * 0':
			await env.SCRAPE_EVENTS.create({
				id: `events-weekly-${Date.now()}`,
				params: {
					startPage: 3,
					endPage: 20,
				},
			});
			break;
	}
}

/**
 * @todo Add documentation
 */
async function trackLiveMatches(env: Env): Promise<void> {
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
			await env.SCRAPE_MATCH_DETAIL.create({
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
	const db = drizzle(env.DB, { schema });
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
}
