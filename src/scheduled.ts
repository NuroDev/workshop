import { getDb, schema } from '~/db';
import {
	getEvents,
	// getNumEventPages
} from '~/scraper/events';
import { ScheduleController } from '~/utils/schedule-controller';

export const scheduled = new ScheduleController()

	// Fetch, parse & store all upcoming events every hour
	.cron('*/30 * * * *', async (c): Promise<void> => {
		console.info('Updating upcoming events...');

		// // TODO(@nurodev): Re-enable when queue's have been added
		// const numPages = await getNumEventPages();
		// if (!numPages) return;
		const fetchedEvents = await getEvents(1);

		const db = getDb(c.env.DB);
		for (const event of fetchedEvents) {
			await db
				.insert(schema.events)
				.values({
					dateEnd: event.dateEnd,
					dateStart: event.dateStart,
					id: event.id,
					logo: event.logo,
					prize: event.prize,
					regionCode: event.regionCode,
					status: event.status,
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
						status: event.status,
						title: event.title,
						updatedAt: new Date(),
						url: event.url,
					},
				});
		}
	});
