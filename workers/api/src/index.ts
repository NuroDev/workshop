import { app } from '~/router';
import { handleScheduled } from '~/scheduled';

export default {
	fetch: app.fetch,
	scheduled: async (event, env, ctx) => {
		ctx.waitUntil(handleScheduled(event, env));
	},
} satisfies ExportedHandler<Env>;

export { ScrapeEventsWorkflow } from '~/workflows/scrape-events';
export { ScrapeMatchDetailWorkflow } from '~/workflows/scrape-match-detail';
export { ScrapeMatchListWorkflow } from '~/workflows/scrape-match-list';
export { ScrapeNewsWorkflow } from '~/workflows/scrape-news';
