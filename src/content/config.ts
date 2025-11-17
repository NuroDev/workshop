import { defineCollection, z } from 'astro:content';

const events = defineCollection({
	schema: z
		.object({
			$schema: z.string().optional(),
			date: z.coerce.date(),
			hidden: z.boolean().optional().default(false),
			icon: z.string(),
			title: z.string(),
			url: z.string().optional(),
		})
		.strict(),
	type: 'data',
});

const posts = defineCollection({
	schema: z
		.object({
			archived: z.boolean().optional().default(false),
			description: z.string(),
			draft: z.boolean().optional().default(false),
			icon: z.string().default('Newspaper'),
			lastModifiedAt: z.coerce.date().optional(),
			publishedAt: z.coerce.date(),
			title: z.string(),
		})
		.strict(),
	type: 'content',
});

const socialLinks = defineCollection({
	schema: z
		.object({
			$schema: z.string().optional(),
			icon: z.string(),
			name: z.string(),
			url: z.string().url(),
		})
		.strict(),
	type: 'data',
});

export const collections = {
	events,
	posts,
	socialLinks,
};
