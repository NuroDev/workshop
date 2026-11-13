import { app } from '#/router.ts';

export { CareersForwarderWorkflow } from '#/workflows/careers-forwarder.ts';

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
