import { defineCollection, z } from 'astro:content';

const events = defineCollection({
	type: 'data',
	schema: z
		.object({
			$schema: z.string().optional(),
			date: z.coerce.date(),
			title: z.string(),
			url: z.string().optional(),
		})
		.strict(),
});

export const collections = {
	events,
};
