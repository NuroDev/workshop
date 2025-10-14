import { app } from '~/fetch';
import { scheduled } from '~/scheduled';

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export { ScrapeEventsWorkflow, ScrapeNewsWorkflow } from '~/workflows';
