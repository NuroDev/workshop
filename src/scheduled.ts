import { ScheduleController } from '~/controllers/schedule.controller';
import { EventTierIdMap } from '~/parsers/events';
import { getTotalNumPages } from '~/parsers/events/numPages';
import { queue } from '~/queue';

export const scheduled = new ScheduleController().cron(
	'*/30 * * * *',
	async (): Promise<void> => {
		console.info('Queuing event scraping jobs...');

		// Fan out jobs to scrape each page of each tier
		for (const [rawTier, tierId] of Object.entries(EventTierIdMap)) {
			const tier = rawTier as keyof typeof EventTierIdMap;

			const numPages = await getTotalNumPages(tierId);
			if (!numPages)
				throw new Error(`Failed to get number of pages for tier ${tier}`);

			await Promise.all(
				Array.from({ length: numPages }, (_, i) => i + 1).map((page) =>
					queue.send.scrapeEventsPage(
						{
							currentPageNum: page,
							totalNumPages: numPages,
							tier,
						},
						{
							// Random delay between 0-10 seconds
							delaySeconds: Math.floor(Math.random() * 10),
						},
					),
				),
			);

			console.info(`Queued ${numPages} pages for tier ${tier}`);
		}
	},
);
