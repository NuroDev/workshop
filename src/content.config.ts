import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const events = defineCollection({
	loader: glob({ pattern: '**/[^_]*.json', base: './src/content/events' }),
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
});

const posts = defineCollection({
	loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/posts' }),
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
});

const socialLinks = defineCollection({
	loader: glob({ pattern: '**/[^_]*.json', base: './src/content/social-links' }),
	schema: z
		.object({
			$schema: z.string().optional(),
			icon: z.string(),
			name: z.string(),
			url: z.string().url(),
		})
		.strict(),
});

export const collections = {
	events,
	posts,
	socialLinks,
};
