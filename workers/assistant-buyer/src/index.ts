import { app } from '~/router';
import { scheduled } from '~/scheduled';

export { ProductWatcher } from '~/durable-objects/product-watcher';

export default {
	fetch: app.fetch,
	scheduled: scheduled.scheduled,
} satisfies ExportedHandler<Env>;
