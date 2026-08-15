import { app } from '~/router';

export { CareersWatchWorkflow } from '~/workflows/careers-watch';
export { LocalEventsWorkflow } from '~/workflows/local-events';

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
