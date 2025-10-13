import { env } from 'cloudflare:workers';

import { ScheduleController } from '~/controllers/schedule.controller';

export const scheduled = new ScheduleController()
	//
	.handler('*/30 * * * *', async (): Promise<void> => {
		console.info('Scheduled: Triggering event scraper workflow');

		// @ts-expect-error `WorkflowInstance` currently does not include a `[Symbol.dispose]()` method
		using workflow = await env.SCRAPE_EVENTS_WORKFLOW.create();

		console.info(`Scheduled: Workflow instance created: ${workflow.id}`);
	});
