import { app } from '#/router.ts';

const worker: ExportedHandler<Env> = {
	fetch: app.fetch,
};

export default worker;
