import { CRON_SCHEDULES } from '~/config/scheduled';
import {
	createTaskHandler,
	type ScheduleHandler,
} from '~/controllers/schedule.controller';
import { EventTierEnum, EventTierIdMap } from '~/parsers/events';
import { getTotalNumEventPages } from '~/parsers/events/num-pages';
import type { ScrapeEventsWorkflowPayload } from '~/workflows';

/**
 * Creates an event scraper task for a specific cron schedule.
 *
 * @param cron - The cron expression for this schedule
 * @param pageRanges - Array of page ranges to scrape for this schedule
 * @param chunkSize - Number of pages per workflow chunk
 * @param description - Human-readable description of this schedule
 *
 * @returns Task handler function
 */
function createEventScraperTask(
	cron: string,
	pageRanges: Array<{ startPage: number; endPage: number }>,
	chunkSize: number,
	description: string,
): ScheduleHandler {
	return createTaskHandler(async (c): Promise<void> => {
		console.info(
			`Scheduled: Starting event scraper - ${description} (cron: ${cron})`,
		);

		const tiersToProcess =
			c.env.ENVIRONMENT === 'production'
				? Object.values(EventTierEnum.enum)
				: [EventTierEnum.enum.vct];

		console.info(`Scheduled: Processing ${tiersToProcess.length} tiers`);

		const workflows = new Array<
			WorkflowInstanceCreateOptions<ScrapeEventsWorkflowPayload>
		>();

		for (const tier of tiersToProcess) {
			const tierId = EventTierIdMap[tier];
			const totalPages = await getTotalNumEventPages(tierId);

			console.info(
				`Scheduled: ${tier} tier has ${totalPages} total pages, scraping ${pageRanges.length} range(s)`,
			);

			for (const range of pageRanges) {
				const { startPage: rangeStart, endPage: rangeEnd } = range;

				// Cap the end page to the total number of pages available
				const cappedEndPage = Math.min(rangeEnd, totalPages);

				// Skip if range is invalid (start page exceeds total pages)
				if (rangeStart > totalPages) {
					console.info(
						`Scheduled: Skipping ${tier} tier - range ${rangeStart}-${rangeEnd} exceeds total pages ${totalPages}`,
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
						id: `events-${tier}-${startPage}-${endPage}-${idSuffix}`,
						params: {
							tier,
							startPage,
							endPage,
						},
					});
				}
			}
		}

		if (workflows.length === 0) {
			console.info('Scheduled: No workflows to create for this schedule');
			return;
		}

		console.info(`Scheduled: Creating ${workflows.length} workflow instances`);

		// @ts-expect-error `WorkflowInstance` currently does not include a `[Symbol.dispose]()` method
		using instances = await c.env.SCRAPE_EVENTS_WORKFLOW.createBatch(workflows);
		for (const instance of instances) {
			console.info(`Scheduled: Workflow instance created: ${instance.id}`);
		}

		console.info(
			`Scheduled: Successfully created all ${workflows.length} workflow instances`,
		);
	});
}

export const scrapeEventsEvery30Minutes = createEventScraperTask(
	CRON_SCHEDULES.EVERY_30_MINUTES,
	[{ startPage: 1, endPage: 2 }],
	2,
	'Tier 1 pages 1-2',
);

export const scrapeEventsEvery2Hours = createEventScraperTask(
	CRON_SCHEDULES.EVERY_2_HOURS,
	[{ startPage: 1, endPage: 2 }],
	2,
	'Tier 2+ pages 1-2',
);

export const scrapeEventsEvery6Hours = createEventScraperTask(
	CRON_SCHEDULES.EVERY_6_HOURS,
	[{ startPage: 3, endPage: 10 }],
	8,
	'Tier 1 pages 3-10',
);

export const scrapeEventsDaily = createEventScraperTask(
	CRON_SCHEDULES.DAILY,
	[{ startPage: 11, endPage: Number.POSITIVE_INFINITY }],
	50,
	'Tier 1 pages 11+',
);

export const scrapeEventsWeekly = createEventScraperTask(
	CRON_SCHEDULES.WEEKLY,
	[{ startPage: 3, endPage: Number.POSITIVE_INFINITY }],
	50,
	'Tier 2+ pages 3+',
);
