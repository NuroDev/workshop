import { app } from '~/router';
import { scheduled } from '~/scheduled';

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export { LiveMatchTracker } from '~/durable-objects/live-match-tracker';
export { ScrapeEventsWorkflow } from '~/workflows/scrape-events';
export { ScrapeMatchDetailWorkflow } from '~/workflows/scrape-match-detail';
export { ScrapeMatchListWorkflow } from '~/workflows/scrape-match-list';
export { ScrapeNewsWorkflow } from '~/workflows/scrape-news';
