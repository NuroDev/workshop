import { app } from '#/router.ts';

export { CareersForwarderWorkflow } from '#/workflow.ts';

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
