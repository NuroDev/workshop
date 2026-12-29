import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';

import { EventSchema, PostSchema, SocialLinkSchema } from '#/schemas/content.schema.ts';

export const collections = {
	events: defineCollection({
		loader: glob({
			base: new URL('./content/events', import.meta.url),
			pattern: '*.json',
		}),
		schema: EventSchema,
	}),
	posts: defineCollection({
		loader: glob({
			base: new URL('./content/posts', import.meta.url),
			pattern: '**/*.md',
		}),
		schema: PostSchema,
	}),
	socialLinks: defineCollection({
		loader: glob({
			base: new URL('./content/social-links', import.meta.url),
			pattern: '*.json',
		}),
		schema: SocialLinkSchema,
	}),
};
