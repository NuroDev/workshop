import { getDb, schema } from '~/db';
import { ScheduleController } from '~/utils/schedule-controller';
import { getEvents } from '~/utils/scraper';

export const controller = new ScheduleController()

	// Fetch, parse & store all upcoming events every hour
	.cron('*/30 * * * *', async (c) => {
		console.info('Updating upcoming events...');
		const fetchedEvents = await getEvents();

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
