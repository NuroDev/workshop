import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { type ParsedEventListItem, parseEventList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '~/db/schema';

interface ScrapeEventsParams {
	startPage: number;
	endPage: number;
}

export class ScrapeEventsWorkflow extends WorkflowEntrypoint<Env, ScrapeEventsParams> {
	async run(event: WorkflowEvent<ScrapeEventsParams>, step: WorkflowStep) {
		const { endPage, startPage } = event.payload;

		const db = drizzle(this.env.DB, { schema });

		const allEvents = new Array<ParsedEventListItem>();
		for (let page = startPage; page <= endPage; page++) {
			const events = await step.do(`fetch-and-parse-page-${page}`, async () => {
				const response = await client.events.$get({
					query: {
						page: String(page),
					},
				});
				if (!response.ok) throw new Error(response.statusText);

				const html = await response.text();
				const result = parseEventList(html);
				if (result.isErr()) throw new Error(result.error.message);

				return result.value;
			});

			allEvents.push(...events);
		}

		// TODO(@nurodev) Enrich events with ISO dates by fetching event detail
		// pages (using parseEventDetail). List pages omit the year from dates
		// (e.g. "Aug 16" instead of "2025-08-16"). The detail page parser and
		// VlrClient route (/event/:id/:slug) are already implemented — just need
		// to wire them in here before the upsert step.

		await step.do('upsert-events', async () => {
			for (const evt of allEvents) {
				await db
					.insert(schema.events)
					.values({
						dateEnd: evt.dateEnd,
						dateStart: evt.dateStart,
						id: evt.id,
						logo: evt.logo,
						prize: evt.prize,
						region: evt.region,
						status: evt.status,
						tier: evt.tier,
						title: evt.title,
						updatedAt: new Date(),
						url: evt.url,
					})
					.onConflictDoUpdate({
						set: {
							dateEnd: evt.dateEnd,
							dateStart: evt.dateStart,
							logo: evt.logo,
							prize: evt.prize,
							region: evt.region,
							status: evt.status,
							tier: evt.tier,
							title: evt.title,
							updatedAt: new Date(),
						},
						target: schema.events.id,
					});
			}
		});
	}
}
