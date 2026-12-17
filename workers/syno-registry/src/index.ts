import { app } from '#/router.ts';

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
