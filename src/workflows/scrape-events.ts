import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { Client } from '@valor/vlr-client';
import * as schema from '@valor/database/schema';
import { parseEventList } from '@valor/scraper';
import { drizzle } from 'drizzle-orm/d1';
import type { Env } from '~/types';

interface ScrapeEventsParams {
	endPage: number;
	startPage: number;
}

export class ScrapeEventsWorkflow extends WorkflowEntrypoint<Env, ScrapeEventsParams> {
	async run(event: WorkflowEvent<ScrapeEventsParams>, step: WorkflowStep) {
		const { endPage, startPage } = event.payload;
		const client = new Client();

		for (let page = startPage; page <= endPage; page++) {
			const html = await step.do(`fetch-events-page-${page}`, async () => {
				const result = await client.fetchEvents(page);
				if (result.isErr()) throw new Error(result.error.message);
				return result.value;
			});

			const events = await step.do(`parse-events-page-${page}`, async () => {
				const result = parseEventList(html);
				if (result.isErr()) throw new Error(result.error.message);
				return result.value;
			});

			await step.do(`upsert-events-page-${page}`, async () => {
				const db = drizzle(this.env.DB, { schema });

				for (const evt of events) {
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

			if (page < endPage) {
				await step.sleep('rate-limit', '1 second');
			}
		}
	}
}
