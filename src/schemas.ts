import { z } from '@hono/zod-openapi';

const EventRegionEnum = z
	.enum([
		'ap', // asia-pacific
		'br', // Brazil
		'cn', // china
		'col', // collegiate
		'eu', // europe
		'gc', // game-changers
		'jp', // japan
		'kr', // korea
		'la-n', // la-n
		'la-s', // la-s
		'la', // latin-america
		'mn', // mena
		'na', // north-america
		'oce', // oceania
	])
	.openapi({
		description: 'The region the event is taking place in',
		example: 'eu',
	});

const EventStatusEnum = z.enum(['upcoming', 'completed']).openapi({
	description: 'The status of the event',
});

export const EventSchema = z
	.object({
		region: EventRegionEnum,
		status: EventStatusEnum,
		url: z.url().openapi({
			description: 'The URL to the event on VLR.gg',
			example: 'https://www.vlr.gg/event/1234/example-event',
		}),
	})
	.openapi('Event', {
		title: 'Event',
		description: 'A Valorant esports event',
	});
