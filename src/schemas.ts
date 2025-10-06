import { z } from '@hono/zod-openapi';

export const EventPrizePoolSchema = z
	.string()
	.nullable()
	.transform((value) => {
		if (!value || value === 'TBD') return null;
		const normalizedValue = value.replace(/[$,]/g, '');
		const parsedValue = Number.parseFloat(normalizedValue);
		return Number.isNaN(parsedValue) ? null : parsedValue;
	});

export const EventRegionCodeEnum = z
	.enum([
		'ar', // Argentina
		'au', // Australia
		'br', // Brazil
		'ca', // Canada
		'cn', // China
		'de', // Germany
		'dk', // Denmark
		'es', // Spain
		'eu', // Europe
		'fr', // France
		'id', // Indonesia
		'in', // India
		'is', // Iceland
		'jp', // Japan
		'kr', // Korea
		'mx', // Mexico
		'my', // Malaysia
		'ph', // Philippines
		'ru', // Russia
		'th', // Thailand
		'tr', // Turkey
		'tw', // Taiwan
		'un', // United Nation
		'us', // United States
		'vn', // Vietnam
	])
	.openapi({
		description: 'The region the event is taking place in',
	});

export const EventStatusEnum = z.enum(['upcoming', 'completed']).openapi({
	description: 'The status of the event',
});

export const EventSchema = z
	.object({
		date: z
			.object({
				start: z.date().openapi('', {
					description: 'The start date of the event',
				}),
				end: z.date().openapi('', {
					description: 'The end date of the event',
				}),
			})
			.nullable(),
		id: z.number().int().positive(),
		logo: z.url(),
		prize: EventPrizePoolSchema,
		region: z.object({ code: EventRegionCodeEnum }).nullable(),
		status: EventStatusEnum,
		title: z.string(),
		url: z.url().openapi({
			description: 'The URL to the event on VLR.gg',
			example: 'https://www.vlr.gg/event/1234/example-event',
		}),
	})
	.openapi('Event', {
		title: 'Event',
		description: 'A Valorant esports event',
	});
