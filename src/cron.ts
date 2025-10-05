import { EventStatusEnum } from '~/schemas';
import { getCompletedEvents, getUpcomingEvents } from '~/scraper';
import { CronController } from '~/utils/cron-controller';

export const controller = new CronController();

// Fetch, parse & store all upcoming events every hour
controller.cron('0 * * * *', async (c) => {
	console.info('Updating upcoming events...');
	const events = await getUpcomingEvents();
	await Promise.all(
		events.map((event) =>
			c.env.KV.put(
				`events/${EventStatusEnum.enum.upcoming}/${event.id}`,
				JSON.stringify(event),
				// TODO(@nurodev): Add expiration (TTL)
			),
		),
	);
});

// Fetch, parse & store all completed events every hour
controller.cron('0 * * * *', async (c) => {
	console.info('Updating completed events...');
	const events = await getCompletedEvents();
	await Promise.all(
		events.map((event) =>
			c.env.KV.put(
				`events/${EventStatusEnum.enum.completed}/${event.id}`,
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
