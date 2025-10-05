import { CronController } from '~/utils/cron-controller';

export const controller = new CronController();

controller.cron('0 * * * *', async (c) => {
	console.log('Updating upcoming events...');
});

controller.cron('0 * * * *', async (c) => {
	console.log('Updating completed events...');
});

controller.cron('* * * * *', () => {
	console.log('Running tasks every minute...');
});
