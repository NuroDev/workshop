import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { defineCollection } from 'astro:content';

import { d1 } from '#/collection-storage/d1/index.ts';
import { COLLECTIONS_DATABASE_ID } from '#/constants.ts';

const events = defineCollection({
	loader: glob({ base: './src/content/events', pattern: '**/[^_]*.json' }),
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
	loader: glob({ base: './src/content/posts', pattern: '**/[^_]*.{md,mdx}' }),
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
	storage: d1({
		binding: 'COLLECTIONS',
		databaseId: COLLECTIONS_DATABASE_ID,
	}),
});

const socialLinks = defineCollection({
	loader: glob({ base: './src/content/social-links', pattern: '**/[^_]*.json' }),
	schema: z
		.object({
			$schema: z.string().optional(),
			icon: z.string(),
			name: z.string(),
			url: z.url(),
		})
		.strict(),
});

export const collections = {
	events,
	posts,
	socialLinks,
};
