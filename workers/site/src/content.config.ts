import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';

import { EventSchema, PostSchema, SocialLinkSchema } from '#/schemas/content.schema.ts';

export const collections = {
	events: defineCollection({
		loader: glob({
			base: './src/content/events',
			pattern: '*.json',
		}),
		schema: EventSchema,
	}),
	posts: defineCollection({
		loader: glob({
			base: './src/content/posts',
			pattern: '**/*.md',
		}),
		schema: PostSchema,
	}),
	socialLinks: defineCollection({
		loader: glob({
			base: './src/content/social-links',
			pattern: '*.json',
		}),
		schema: SocialLinkSchema,
	}),
};
