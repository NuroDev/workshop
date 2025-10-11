import { z } from 'zod';

import { QueueController } from '~/controllers/queue.controller';
import { EventTierEnum } from '~/parsers/events';

export const queue = new QueueController('EVENTS_QUEUE').handler(
	'scrapeEventsPage',
	z.object({
		currentPageNum: z.number().int().positive(),
		totalNumPages: z.number().int().positive(),
		tier: EventTierEnum,
	}),
	async (c) => {
		const { currentPageNum, tier } = c.payload;

		console.info(
			`Processing events for ${tier} page ${currentPageNum} of ${c.payload.totalNumPages}`,
		);
	},
);
