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

const notes = defineCollection({
	type: 'content',
	schema: z
		.object({
			title: z.string(),
			description: z.string(),
			createdAt: z.coerce.date(),
			updatedAt: z.coerce.date().optional(),
			draft: z.boolean().optional().default(true),
			heroImageUrl: z.string().optional(),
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

export const collections = {
	events,
	notes,
	referrals,
};
