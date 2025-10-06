import { getDb, schema } from '~/db';
import { getEvents } from '~/scraper';
import { CronController } from '~/utils/cron-controller';

export const controller = new CronController();

// Fetch, parse & store all upcoming events every hour
controller.cron('*/30 * * * *', async (c) => {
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

// Fetch, parse & store all currently on-going matches every minute
controller.cron('* * * * *', () => {
	console.info('Running tasks every minute...');
});
