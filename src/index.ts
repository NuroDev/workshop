import { app } from '~/fetch';
import { scheduled } from '~/scheduled';
import type { QueueBody } from '~/utils/queue-controller';

export default {
	fetch: app.fetch,
	scheduled: scheduled.scheduled,
} satisfies ExportedHandler<Env, QueueBody>;
