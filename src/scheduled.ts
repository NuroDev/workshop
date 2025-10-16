import {
	defineScheduledTask,
	ScheduleController,
} from '~/controllers/schedule.controller';
import { EventTierEnum, EventTierIdMap } from '~/parsers/events';
import { getTotalNumEventPages } from '~/parsers/events/numPages';
import { getTotalNumNewsPages } from '~/parsers/news/numPages';
import type { ScrapeEventsWorkflowPayload, ScrapeNewsWorkflowPayload } from '~/workflows';

const EVENTS_PAGES_PER_CHUNK = 50;
const NEWS_PAGES_PER_CHUNK = 30;

const _scrapeEventsTask = defineScheduledTask(async (c): Promise<void> => {
	console.info('Scheduled: Starting event scraper coordination');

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

		console.info(`Scheduled: ${tier} tier has ${totalPages} pages`);

		for (
			let startPage = 1;
			startPage <= totalPages;
			startPage += EVENTS_PAGES_PER_CHUNK
		) {
			const endPage = Math.min(startPage + EVENTS_PAGES_PER_CHUNK - 1, totalPages);
			workflows.push({
				params: {
					tier,
					startPage,
					endPage,
				},
			});
		}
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

const scrapeNewsTask = defineScheduledTask(async (c): Promise<void> => {
	console.info('Scheduled: Starting news scraper coordination');

	const totalPages = await getTotalNumNewsPages();

	console.info(`Scheduled: News has ${totalPages} pages`);

	const workflows = new Array<
		WorkflowInstanceCreateOptions<ScrapeNewsWorkflowPayload>
	>();
	for (let startPage = 1; startPage <= totalPages; startPage += NEWS_PAGES_PER_CHUNK) {
		const endPage = Math.min(startPage + NEWS_PAGES_PER_CHUNK - 1, totalPages);
		workflows.push({
			params: {
				startPage,
				endPage,
			},
		});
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

export const scheduled = new ScheduleController()
	// .handler('*/30 * * * *', scrapeEventsTask)
	.handler('*/30 * * * *', scrapeNewsTask);
