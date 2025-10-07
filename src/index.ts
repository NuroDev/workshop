import { app } from '~/fetch';
import { controller } from '~/scheduled';

export default {
	fetch: app.fetch,
	scheduled: controller.scheduled,
} satisfies ExportedHandler<Env>;
