import { app } from '~/router';

export { JobWatchWorkflow } from '~/workflows/job-watch';

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
