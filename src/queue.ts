import { z } from 'zod';

import { QueueController } from '~/controllers/queue.controller';
import { getDb, schema } from '~/db';
import { EventTierEnum, EventTierIdMap, parseEventsPage } from '~/parsers/events';
import { vlr } from '~/utils/client';
import { parseHtml } from '~/utils/dom';

export const queue = new QueueController('PARSER_QUEUE')
	//
	.handler(
		'scrapeEventsPage',
		z.object({
			currentPageNum: z.number().int().positive(),
			totalNumPages: z.number().int().positive(),
			tier: EventTierEnum,
		}),
		async (c) => {
			const { currentPageNum, totalNumPages, tier } = c.payload;
			const db = getDb(c.env.DB);

			console.info(`Queue: Processing ${tier} page ${currentPageNum}/${totalNumPages}`);

			const html = await vlr.events
				.$get({
					query: {
						page: currentPageNum.toString(),
						region: 'all',
						tier: EventTierIdMap[tier],
					},
				})
				.then((res) => res.text())
				.then(parseHtml);

			const events = await parseEventsPage(tier, html);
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

			console.info(
				`Queue: Processed ${tier} page ${currentPageNum}/${totalNumPages} (${events.length} events)`,
			);
		},
	);
