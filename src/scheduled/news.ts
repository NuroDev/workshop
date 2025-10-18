import { CRON_SCHEDULES } from '~/config/scheduled';
import {
	createTaskHandler,
	type ScheduleHandler,
} from '~/controllers/schedule.controller';
import { getTotalNumNewsPages } from '~/parsers/news/num-pages';
import type { ScrapeNewsWorkflowPayload } from '~/workflows';

/**
 * Creates a news scraper task for a specific cron schedule.
 *
 * @param cron - The cron expression for this schedule
 * @param pageRanges - Array of page ranges to scrape for this schedule
 * @param chunkSize - Number of pages per workflow chunk
 * @param description - Human-readable description of this schedule
 *
 * @returns Task handler function
 */
function createNewsScraperTask(
	cron: string,
	pageRanges: Array<{ startPage: number; endPage: number }>,
	chunkSize: number,
	description: string,
): ScheduleHandler {
	return createTaskHandler(async (c): Promise<void> => {
		console.info(`Scheduled: Starting news scraper - ${description} (cron: ${cron})`);

		const totalPages = await getTotalNumNewsPages();

		console.info(
			`Scheduled: News has ${totalPages} total pages, scraping ${pageRanges.length} range(s)`,
		);

		const workflows = new Array<
			WorkflowInstanceCreateOptions<ScrapeNewsWorkflowPayload>
		>();

		for (const range of pageRanges) {
			const { startPage: rangeStart, endPage: rangeEnd } = range;

			// Cap the end page to the total number of pages available
			const cappedEndPage = Math.min(rangeEnd, totalPages);

			// Skip if range is invalid (start page exceeds total pages)
			if (rangeStart > totalPages) {
				console.info(
					`Scheduled: Skipping range ${rangeStart}-${rangeEnd} - exceeds total pages ${totalPages}`,
				);
				continue;
			}

			for (
				let startPage = rangeStart;
				startPage <= cappedEndPage;
				startPage += chunkSize
			) {
				const endPage = Math.min(startPage + chunkSize - 1, cappedEndPage);
				const idSuffix = crypto.randomUUID().split('-').slice(0, 2).join('');
				workflows.push({
					id: `pages-${startPage}-${endPage}-${idSuffix}`,
					params: {
						startPage,
						endPage,
					},
				});
			}
		}

		if (workflows.length === 0) {
			console.info('Scheduled: No workflows to create for this schedule');
			return;
		}

		console.info(`Scheduled: Creating ${workflows.length} workflow instances`);

		// @ts-expect-error `WorkflowInstance` currently does not include a `[Symbol.dispose]()` method
		using instances = await c.env.SCRAPE_NEWS_WORKFLOW.createBatch(workflows);
		for (const instance of instances) {
			console.info(`Scheduled: Workflow instance created: ${instance.id}`);
		}

		console.info(
			`Scheduled: Successfully created all ${workflows.length} workflow instances`,
		);
	});
}

export const scrapeNewsEvery30Minutes = createNewsScraperTask(
	CRON_SCHEDULES.EVERY_30_MINUTES,
	[{ startPage: 1, endPage: 2 }],
	2,
	'pages 1-2',
);

export const scrapeNewsEvery6Hours = createNewsScraperTask(
	CRON_SCHEDULES.EVERY_6_HOURS,
	[{ startPage: 3, endPage: 10 }],
	8,
	'pages 3-10',
);

export const scrapeNewsDaily = createNewsScraperTask(
	CRON_SCHEDULES.DAILY,
	[{ startPage: 11, endPage: Number.POSITIVE_INFINITY }],
	30,
	'pages 11+',
);
