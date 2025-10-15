import { z } from '@hono/zod-openapi';

import { createSchemaFactory } from 'drizzle-zod';
import * as schema from '~/db/schema';

const { createSelectSchema } = createSchemaFactory({ zodInstance: z });

export const SelectEventSchema = createSelectSchema(schema.events, {
	dateStart: (s) =>
		s.openapi({ description: 'The start date of the event', example: new Date() }),

	dateEnd: (s) =>
		s.openapi({ description: 'The end date of the event', example: new Date() }),

	id: z.number().int().positive().openapi({
		description: 'The unique ID of the event',
	}),

	logo: z.url().openapi({
		description: 'The URL to the logo of the event',
		example: 'https://owcdn.net/img/1234.png',
	}),

	prize: (s) => s.int().positive().min(0).openapi({ example: 1_000_000 }),

	regionCode: (s) => s.openapi({ description: 'The region code of the event' }),

	regionName: (s) =>
		s.openapi({ description: 'The name of the region the event is held in' }),

	status: (s) => s.openapi({ description: 'The status of the event' }),

	tier: (s) => s.openapi({ description: 'The tier of the event' }),

	title: (s) => s.openapi({ description: 'The title of the event' }),

	// TODO(@nurodev): Add hostname regex pattern
	url: z.url().openapi({
		description: 'The URL to the event on VLR.gg',
		example: 'https://www.vlr.gg/event/1234/example-event',
	}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Event', {
		title: 'Event',
		description: 'A Valorant esports event',
	});

export type SelectEvent = z.infer<typeof SelectEventSchema>;

export const SelectArticlesSchema = createSelectSchema(schema.articles, {
	id: z.number().int().positive().openapi({
		description: 'The unique ID of the news article',
	}),

	publishedAt: (s) =>
		s.openapi({
			description: 'The date the news article was published',
			example: new Date(),
		}),

	regionCode: (s) => s.openapi({ description: 'The region code of the news article' }),

	regionName: (s) =>
		s.openapi({ description: 'The name of the region the news article is about' }),

	title: (s) => s.openapi({ description: 'The title of the news article' }),

	// TODO(@nurodev): Add hostname regex pattern
	url: z.url().openapi({
		description: 'The URL to the news article on VLR.gg',
		example: 'https://www.vlr.gg/1234/example-news-article',
	}),
})
	.omit({
		createdAt: true,
		updatedAt: true,
	})
	.openapi('Article', {
		title: 'Article',
		description: 'A news article about Valorant esports',
	});

export type SelectArticles = z.infer<typeof SelectArticlesSchema>;
