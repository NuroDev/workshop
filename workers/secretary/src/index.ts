import { app } from '~/router';

export { CareersWatchWorkflow } from '~/workflows/careers-watch';

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
