import { defineCollection, z } from 'astro:content';

const events = defineCollection({
	type: 'data',
	schema: z
		.object({
			title: z.string(),
			description: z.string().optional(),
			date: z.coerce.date(),
			icon: z.string(),
			link: z
				.object({
					text: z.string(),
					url: z.string(),
				})
				.optional(),
		})
		.strict(),
});

const posts = defineCollection({
	type: 'content',
	schema: ({ image }) =>
		z
			.object({
				title: z.string(),
				description: z.string(),
				publishedAt: z.coerce.date(),
				lastModifiedAt: z.coerce.date().optional(),
				draft: z.boolean().optional().default(false),
				hero: z.object({
					alt: z.string(),
					originalSrc: z.string().url().optional(),
					src: image(),
				}),
			})
			.strict(),
});

const referrals = defineCollection({
	type: 'data',
	schema: z
		.object({
			aliases: z.array(z.string()).optional(),
			bonus: z.string().optional(),
			code: z.string(),
			color: z.string().startsWith('#'),
			description: z.string(),
			homepage: z.string().url(),
			icon: z.string(),
			name: z.string(),
			slug: z.string(),
			url: z.string(),
		})
		.strict(),
});

const skills = defineCollection({
	type: 'data',
	schema: z
		.object({
			background: z.string().startsWith('#'),
			textColor: z.string().startsWith('#').optional().default('#fff'),
			icon: z.string(),
			name: z.string(),
			url: z.string().url().optional(),
		})
		.strict(),
});

export const collections = {
	events,
	posts,
	referrals,
	skills,
};
