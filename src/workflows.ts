import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import type { z } from 'zod';

import { getDb, schema } from '~/db';
import { type EventTierEnum, EventTierIdMap, parseEventsPage } from '~/parsers/events';
import { getTotalNumPages } from '~/parsers/events/numPages';
import { vlr } from '~/utils/client';
import { parseHtml } from '~/utils/dom';

export interface ScrapeEventsWorkflowPayload {
	tier: z.infer<typeof EventTierEnum>;
}

export class ScrapeEventsWorkflow extends WorkflowEntrypoint<
	Env,
	ScrapeEventsWorkflowPayload
> {
	async run(
		{ payload }: WorkflowEvent<ScrapeEventsWorkflowPayload>,
		step: WorkflowStep,
	) {
		console.info('Workflow: Starting event scraper');

		const { tier } = payload;
		const db = getDb(this.env.DB);

		const start = Date.now();

		const numPages = await step.do(`query-${tier}-pages`, async () => {
			const tierId = EventTierIdMap[tier];
			const numPages = await getTotalNumPages(tierId);

			console.info(`Workflow: Scraping ${tier} tier (${numPages} pages)`);

			return numPages;
		});

		for (let pageNum = 1; pageNum <= numPages; pageNum++) {
			const htmlText = await step.do(`fetch-${tier}-page-${pageNum}-html`, () =>
				vlr.events
					.$get({
						query: {
							page: pageNum.toString(),
							region: 'all',
							tier: EventTierIdMap[tier],
						},
					})
					.then((res) => res.text()),
			);

			const events = await step.do(`parse-${tier}-page-${pageNum}`, () => {
				const html = parseHtml(htmlText);
				return parseEventsPage(tier, html);
			});

			await step.do(`upsert-${tier}-page-${pageNum}-events`, async () => {
				for (const event of events) {
					await db
						.insert(schema.events)
						.values({
							dateEnd: event.dateEnd,
							dateStart: event.dateStart,
							id: event.id,
							logo: event.logo,
							prize: event.prize,
							regionCode: event.regionCode,
							regionName: event.regionName,
							status: event.status,
							tier: event.tier,
							title: event.title,
							updatedAt: new Date(),
							url: event.url,
						})
						.onConflictDoUpdate({
							target: schema.events.id,
							set: {
								dateEnd: event.dateEnd,
								dateStart: event.dateStart,
								logo: event.logo,
								prize: event.prize,
								regionCode: event.regionCode,
								regionName: event.regionName,
								status: event.status,
								tier: event.tier,
								title: event.title,
								updatedAt: new Date(),
								url: event.url,
							},
						});
				}
			});

			console.info(
				`Workflow: Processed ${tier} page ${pageNum}/${numPages} (${events.length} events)`,
			);

			if (pageNum < numPages)
				await step.sleep(`delay-after-${tier}-page-${pageNum}`, '2 second');
		}

		const end = Date.now();

		console.info(
			`Workflow: Completed ${tier} tier (${numPages} pages) in ${end - start}ms`,
		);
	}
}
