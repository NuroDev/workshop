import { app } from '~/fetch';
import { controller } from '~/schedule';

export default {
	fetch: app.fetch,
	scheduled: controller.scheduled,
} satisfies ExportedHandler<Env>;
