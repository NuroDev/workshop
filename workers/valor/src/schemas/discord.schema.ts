import { z } from 'zod';

export const ForumSchema = z.object({
	available_tags: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
		}),
	),
});

/**
 * The first message of the thread has the same id.
 */
export const ThreadSchema = z.object({
	id: z.string(),
});
