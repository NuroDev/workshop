import { z } from 'zod';

export const QueueListSchema = z.array(
	z.object({
		queue_id: z.string(),
	}),
);

export const SubscriptionListSchema = z.array(
	z.object({
		source: z.object({
			type: z.string(),
			// Only some types of source belong to a Worker.
			worker_name: z.string().optional(),
		}),
	}),
);
