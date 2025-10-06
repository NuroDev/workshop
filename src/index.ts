import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { asc, desc, eq } from 'drizzle-orm';

import { controller } from '~/cron';
import { getDb, schema } from '~/db';
import { event } from '~/db/zod';

export const app = new OpenAPIHono<{ Bindings: Env }>()
	// GET /health
	.openapi(
		createRoute({
			method: 'get',
			path: '/health',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.null(),
							}),
						},
					},
					description: 'Successful Response',
				},
			},
		}),
		(c) =>
			c.json(
				{
					data: null,
					error: null,
				},
				200,
			),
	)

	// GET /events
	.openapi(
		createRoute({
			method: 'get',
			path: '/events',
			request: {
				query: z.object({
					// cursor: z.coerce.number().int().positive().nullish(),
					limit: z.coerce.number().int().positive().max(100).default(20),
					order: z.enum(['asc', 'desc']).default('desc'),
					status: event.select.shape.status.optional(),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								// cursor: z.number().int().positive().nullish(),
								data: z.array(event.select),
								error: z.null(),
							}),
						},
					},
					description: 'All upcoming & completed events',
				},
			},
		}),
		async (c) => {
			const {
				// cursor,
				limit,
				order,
				status,
			} = c.req.valid('query');

			const db = getDb(c.env.DB);

			const query = db
				.select({
					dateEnd: schema.events.dateEnd,
					dateStart: schema.events.dateStart,
					id: schema.events.id,
					logo: schema.events.logo,
					prize: schema.events.prize,
					regionCode: schema.events.regionCode,
					status: schema.events.status,
					title: schema.events.title,
					url: schema.events.url,
				})
				.from(schema.events)
				.limit(limit)
				.orderBy(
					order === 'asc'
						? asc(schema.events.dateStart)
						: desc(schema.events.dateStart),
				);

			if (status) query.where(eq(schema.events.status, status));
			const events = await query;

			return c.json({
				cursor: null,
				data: events,
				error: null,
			});
		},
	)

	.doc('/spec.json', (c) => ({
		info: {
			description: 'Unofficial VLR.gg API',
			title: 'VLR.gg API',
			version: '1.0.0',
		},
		openapi: '3.0.0',
		servers: [
			{
				url: new URL(c.req.url).origin,
			},
		],
		security: [],
	}))

	.get(
		'/',
		Scalar<{ Bindings: Env }>((c) => ({
			pageTitle: 'VLR.gg API',
			showToolbar: c.env.ENVIRONMENT === 'production' ? 'never' : undefined,
			theme: 'saturn',
			title: 'VLR.gg API',
			url: '/spec.json',
		})),
	);

export default {
	fetch: app.fetch,
	scheduled: controller.scheduled,
} satisfies ExportedHandler<Env>;
