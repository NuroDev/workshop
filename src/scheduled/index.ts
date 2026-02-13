import { Client } from '@valor/vlr-client';
import * as schema from '@valor/database/schema';
import { parseMatchList } from '@valor/scraper';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { Env } from '~/types';

export async function handleScheduled(event: ScheduledEvent, env: Env): Promise<void> {
	const cron = event.cron;

	switch (cron) {
		// Every minute: live match tracking
		case '* * * * *':
			await trackLiveMatches(env);
			break;

		// Every 30 min: upcoming matches, events, news
		case '*/30 * * * *':
			await env.SCRAPE_MATCH_LIST.create({
				id: `upcoming-${Date.now()}`,
				params: { endPage: 2, startPage: 1, type: 'upcoming' },
			});
			await env.SCRAPE_EVENTS.create({
				id: `events-frequent-${Date.now()}`,
				params: { endPage: 2, startPage: 1 },
			});
			await env.SCRAPE_NEWS.create({
				id: `news-frequent-${Date.now()}`,
				params: { endPage: 2, startPage: 1 },
			});
			break;

		// Every 2 hours: recent results + events
		case '0 */2 * * *':
			await env.SCRAPE_MATCH_LIST.create({
				id: `results-2h-${Date.now()}`,
				params: { endPage: 3, startPage: 1, type: 'results' },
			});
			await env.SCRAPE_EVENTS.create({
				id: `events-2h-${Date.now()}`,
				params: { endPage: 2, startPage: 1 },
			});
			break;

		// Every 6 hours: deeper scrape
		case '0 */6 * * *':
			await env.SCRAPE_EVENTS.create({
				id: `events-6h-${Date.now()}`,
				params: { endPage: 10, startPage: 3 },
			});
			await env.SCRAPE_NEWS.create({
				id: `news-6h-${Date.now()}`,
				params: { endPage: 10, startPage: 3 },
			});
			break;

		// Daily: deep scrape
		case '0 0 * * *':
			await env.SCRAPE_MATCH_LIST.create({
				id: `results-daily-${Date.now()}`,
				params: { endPage: 10, startPage: 4, type: 'results' },
			});
			break;

		// Weekly: all events deep
		case '0 0 * * 0':
			await env.SCRAPE_EVENTS.create({
				id: `events-weekly-${Date.now()}`,
				params: { endPage: 20, startPage: 3 },
			});
			break;
	}
}

async function trackLiveMatches(env: Env): Promise<void> {
	const client = new Client();
	const result = await client.fetchMatches();
	if (result.isErr()) return;

	const parsed = parseMatchList(result.value);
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
