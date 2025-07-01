import { defineCollection, z } from 'astro:content';
import * as Icons from 'lucide-preact';

const IconKeys = Object.keys(Icons) as [string, ...Array<string>];

const events = defineCollection({
	schema: z
		.object({
			$schema: z.string().optional(),
			date: z.coerce.date(),
			icon: z.enum(IconKeys),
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
			icon: z.enum(IconKeys).default('Newspaper'),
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
