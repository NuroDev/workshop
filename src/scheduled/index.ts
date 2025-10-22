import { ScheduleController } from '~/controllers/schedule.controller';
// import {
// 	scrapeEventsDaily,
// 	scrapeEventsEvery2Hours,
// 	scrapeEventsEvery6Hours,
// 	scrapeEventsEvery30Minutes,
// 	scrapeEventsWeekly,
// } from '~/scheduled/events';
import {
	// scrapeNewsDaily,
	// scrapeNewsEvery6Hours,
	scrapeNewsEvery30Minutes,
} from '~/scheduled/news';
import { CRON_SCHEDULES } from '~/utils/scheduled';

export const scheduled = new ScheduleController()
	// Events
	// .handler(CRON_SCHEDULES.EVERY_30_MINUTES, scrapeEventsEvery30Minutes)
	// .handler(CRON_SCHEDULES.EVERY_2_HOURS, scrapeEventsEvery2Hours)
	// .handler(CRON_SCHEDULES.EVERY_6_HOURS, scrapeEventsEvery6Hours)
	// .handler(CRON_SCHEDULES.DAILY, scrapeEventsDaily)
	// .handler(CRON_SCHEDULES.WEEKLY, scrapeEventsWeekly)

	// News
	.handler(CRON_SCHEDULES.EVERY_30_MINUTES, scrapeNewsEvery30Minutes);
// .handler(CRON_SCHEDULES.EVERY_6_HOURS, scrapeNewsEvery6Hours)
// .handler(CRON_SCHEDULES.DAILY, scrapeNewsDaily);
