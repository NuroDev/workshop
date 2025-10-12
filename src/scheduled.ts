import { ScheduleController } from '~/controllers/schedule.controller';
import { EventTierEnum, EventTierIdMap } from '~/parsers/events';
import { getTotalNumPages } from '~/parsers/events/numPages';
import { queue } from '~/queue';

export const scheduled = new ScheduleController().cron(
	'*/30 * * * *',
	async (): Promise<void> => {
		console.info('Preparing to queue event scraping jobs...');

		// Fan out jobs to scrape each page of each tier
		for (const tier of Object.values(EventTierEnum.enum)) {
			const tierId = EventTierIdMap[tier];

			const numTierPages = await getTotalNumPages(tierId);

			console.log(`Queuing ${numTierPages} pages for ${tier} tier`);

			const pageIndexArray = Array.from({ length: numTierPages }, (_, i) => i + 1);
			await Promise.all(
				pageIndexArray.map((page) =>
					queue.send.scrapeEventsPage(
						{
							currentPageNum: page,
							totalNumPages: numTierPages,
							tier,
						},
						{
							// Add a small random delay between 1-5 seconds to help avoid hammering vlr.gg
							delaySeconds: Math.floor(Math.random() * 5) + 1,
						},
					),
				),
			);
		}
	},
);
