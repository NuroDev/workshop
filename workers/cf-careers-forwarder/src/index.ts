import { app } from '#router';

export { CareersForwarderWorkflow } from '#workflows/careers-forwarder';

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
