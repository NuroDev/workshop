import { app } from '#/router.ts';

export { CareersForwarderWorkflow } from './workflows/careers-forwarder.workflow';

const worker: ExportedHandler<Env> = {
	fetch: app.fetch,
};

export default worker;
