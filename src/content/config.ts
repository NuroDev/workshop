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

const posts = defineCollection({
	type: 'content',
	schema: () =>
		z
			.object({
				description: z.string(),
				draft: z.boolean().optional().default(false),
				lastModifiedAt: z.coerce.date().optional(),
				publishedAt: z.coerce.date(),
				title: z.string(),
			})
			.strict(),
});

export const collections = {
	events,
	posts,
};
