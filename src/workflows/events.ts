import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import type { z } from 'zod';

import { getDb, schema } from '~/db';
import { logger } from '~/logger';
import { type EventTierEnum, EventTierIdMap, parseEventsPage } from '~/parsers/events';
import { vlr } from '~/utils/client';
import { parseHtml } from '~/utils/dom';

export interface ScrapeEventsWorkflowPayload {
	/**
	 * The last page to scrape (inclusive).
	 */
	endPage: number;
	/**
	 * The first page to scrape (inclusive
	 */
	startPage: number;
	/**
	 * The event tier to scrape.
	 */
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
		const { tier, startPage, endPage } = payload;
		const db = getDb(this.env.DB);

		logger.workflows.events.info(
			`Starting event scraper for ${tier} tier (pages ${startPage}-${endPage})`,
		);

		const start = Date.now();

		for (let pageNum = startPage; pageNum <= endPage; pageNum++) {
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
				const BATCH_SIZE = 50;
				for (let i = 0; i < events.length; i += BATCH_SIZE) {
					const batch = events.slice(i, i + BATCH_SIZE);
					if (batch.length === 0) continue;

					const queries = batch.map((event) =>
						db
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
							}),
					);

					await db.batch(
						queries as [(typeof queries)[0], ...Array<(typeof queries)[0]>],
					);
				}
			});

			logger.workflows.events.info(
				`Processed ${tier} page ${pageNum}/${endPage} (${events.length} events)`,
			);

			if (pageNum < endPage)
				await step.sleep(`delay-after-${tier}-page-${pageNum}`, '1 second');
		}

		const end = Date.now();
		const totalPages = endPage - startPage + 1;

		logger.workflows.events.info(
			`Completed ${tier} tier (pages ${startPage}-${endPage}, ${totalPages} pages) in ${end - start}ms`,
		);
	}
}
