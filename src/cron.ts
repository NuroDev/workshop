import { getEvents } from '~/scraper';
import { CronController } from '~/utils/cron-controller';

export const controller = new CronController();

// Fetch, parse & store all upcoming events every hour
controller.cron('*/30 * * * *', async (c) => {
	console.info('Updating upcoming events...');
	const events = await getEvents();
	await Promise.all(
		events.map((event) =>
			c.env.KV.put(
				`events/${event.id}`,
				JSON.stringify(event),
				// TODO(@nurodev): Add expiration (TTL)
			),
		),
	);
});

// Fetch, parse & store all currently on-going matches every minute
controller.cron('* * * * *', () => {
	console.info('Running tasks every minute...');
});
