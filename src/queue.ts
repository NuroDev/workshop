import { z } from 'zod';
import { QueueController } from '~/utils/queue-controller';

export const queue = new QueueController<Env>()
	//
	.handler('example', z.object({ name: z.string() }), () => {
		console.log('Running example task');
	})
	//
	.handler('scrape-events', () => {
		console.log('Running scrape-events task');
	});
