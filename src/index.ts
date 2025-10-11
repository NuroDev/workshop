import type { QueueBody } from '~/controllers/queue.controller';
import { app } from '~/fetch';
import { queue } from '~/queue';
import { scheduled } from '~/scheduled';

export default {
	fetch: app.fetch,
	queue: queue.process,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env, QueueBody>;
