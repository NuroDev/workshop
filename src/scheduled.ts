import { env } from 'cloudflare:workers';

import { ScheduleController } from '~/controllers/schedule.controller';
import { EventTierEnum } from '~/parsers/events';
import type { ScrapeEventsWorkflowPayload } from '~/workflows';

export const scheduled = new ScheduleController()
	//
	.handler('*/30 * * * *', async (): Promise<void> => {
		console.info('Scheduled: Triggering event scraper workflow');

		const batchWorkflows = Object.values(EventTierEnum.enum).map(
			(tier): WorkflowInstanceCreateOptions<ScrapeEventsWorkflowPayload> => ({
				params: {
					tier,
				},
			}),
		);

		// @ts-expect-error `WorkflowInstance` currently does not include a `[Symbol.dispose]()` method
		using workflows = await env.SCRAPE_EVENTS_WORKFLOW.createBatch(batchWorkflows);
		for (const workflow of workflows) {
			console.info(`Scheduled: Workflow instance created: ${workflow.id}`);
		}
	});
