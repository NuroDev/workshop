import { app } from '~/router';
import { scheduled } from '~/scheduled';

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export { LiveMatch } from '~/durable-objects/live-match';
export { ScrapeEventsWorkflow } from '~/workflows/scrape-events';
export { ScrapeMatchWorkflow } from '~/workflows/scrape-match';
export { ScrapeMatchesWorkflow } from '~/workflows/scrape-matches';
