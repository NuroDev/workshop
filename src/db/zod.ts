import { z } from '@hono/zod-openapi';
import { createSchemaFactory } from 'drizzle-zod';

import * as schema from '~/db/schema';

const { createSelectSchema } = createSchemaFactory({ zodInstance: z });

// TODO(@nurodev): Add `insert` & `update` schemas
export const event = {
	select: createSelectSchema(schema.events, {
		dateStart: (s) =>
			s.openapi({
				description: 'The start date of the event',
				example: new Date(),
			}),
		dateEnd: (s) =>
			s.openapi({ description: 'The end date of the event', example: new Date() }),
		id: z.number().int().positive(),
		logo: z.url().openapi({
			description: 'The URL to the logo of the event',
			example: 'https://owcdn.net/img/1234.png',
		}),
		prize: (s) =>
			s.openapi({ description: 'The prize pool of the event', example: 1_000_000 }),
		status: (s) => s.openapi({ description: 'The status of the event' }),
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
		}),
};
