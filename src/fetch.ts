import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { and, asc, desc, eq, gt, lt } from 'drizzle-orm';

import { getDb, schema } from '~/db';
import { SelectArticlesSchema, SelectEventSchema } from '~/db/zod';
import { EventStatusEnum, EventTierEnum } from '~/parsers/events';

export const app = new OpenAPIHono<{ Bindings: Env }>({
	defaultHook: (result, c) => {
		if (!result.success)
			return c.json(
				{
					data: null,
					error: {
						message: z.prettifyError(result.error),
					},
				},
				400,
			);
	},
})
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
			tags: ['Health'],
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
					cursor: z.iso.datetime().nullish(),
					limit: z.coerce.number().int().positive().max(100).default(20),
					order: z.enum(['asc', 'desc']).default('desc'),
					status: EventStatusEnum.optional(),
					tier: EventTierEnum.default('vct'),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								cursor: z.iso.datetime().nullish(),
								data: z.array(SelectEventSchema),
								error: z.null(),
							}),
						},
					},
					description: 'All upcoming & completed events',
				},
				400: {
					content: {
						'application/json': {
							schema: z.object({
								cursor: z.null(),
								data: z.null(),
								error: z.object({
									message: z.string(),
								}),
							}),
						},
					},
					description: 'Invalid request parameters',
				},
			},
			tags: ['Events'],
		}),
		async (c) => {
			const { cursor, limit, order, status, tier } = c.req.valid('query');

			const db = getDb(c.env.DB);
			const isAsc = order === 'asc';

			const filters = [
				cursor &&
					(isAsc
						? gt(schema.events.dateStart, new Date(cursor))
						: lt(schema.events.dateStart, new Date(cursor))),
				status && eq(schema.events.status, status),
				tier && eq(schema.events.tier, tier),
			].filter((v) => !!v);

			const events = await db
				.select({
					dateEnd: schema.events.dateEnd,
					dateStart: schema.events.dateStart,
					id: schema.events.id,
					logo: schema.events.logo,
					prize: schema.events.prize,
					regionCode: schema.events.regionCode,
					regionName: schema.events.regionName,
					status: schema.events.status,
					tier: schema.events.tier,
					title: schema.events.title,
					url: schema.events.url,
				})
				.from(schema.events)
				.where(filters.length > 0 ? and(...filters) : undefined)
				.orderBy(
					isAsc ? asc(schema.events.dateStart) : desc(schema.events.dateStart),
					isAsc ? asc(schema.events.id) : desc(schema.events.id),
				)
				.limit(limit);

			const nextCursor =
				events.length === limit ? events[events.length - 1].dateStart : null;

			return c.json(
				{
					cursor: nextCursor,
					data: events,
					error: null,
				},
				200,
			);
		},
		(result, c) => {
			if (!result.success)
				return c.json(
					{
						cursor: null,
						data: null,
						error: {
							message: z.prettifyError(result.error),
						},
					},
					400,
				);
		},
	)

	// GET /events/:id
	.openapi(
		createRoute({
			method: 'get',
			path: '/events/:id',
			request: {
				params: z.object({
					id: z.coerce.number().int().positive(),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: SelectEventSchema.nullable().openapi({
									example: {},
								}),
								error: z.null(),
							}),
						},
					},
					description: 'A single event by ID',
				},
				400: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.object({
									message: z.string(),
								}),
							}),
						},
					},
					description: 'Invalid request parameters',
				},
				404: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.object({
									message: z.string().openapi({
										example: 'Not Found',
									}),
								}),
							}),
						},
					},
					description: 'No event found',
				},
			},
			tags: ['Events'],
		}),
		async (c) => {
			const { id } = c.req.valid('param');

			const db = getDb(c.env.DB);

			const events = await db
				.select({
					dateEnd: schema.events.dateEnd,
					dateStart: schema.events.dateStart,
					id: schema.events.id,
					logo: schema.events.logo,
					prize: schema.events.prize,
					regionCode: schema.events.regionCode,
					regionName: schema.events.regionName,
					status: schema.events.status,
					tier: schema.events.tier,
					title: schema.events.title,
					url: schema.events.url,
				})
				.from(schema.events)
				.where(eq(schema.events.id, id));

			if (events.length === 1)
				return c.json(
					{
						data: events[0],
						error: null,
					},
					200,
				);

			return c.json(
				{
					data: null,
					error: {
						message: 'Not Found',
					},
				},
				404,
			);
		},
	)

	// GET /news
	.openapi(
		createRoute({
			method: 'get',
			path: '/news',
			request: {
				query: z.object({
					cursor: z.iso.datetime().nullish(),
					limit: z.coerce.number().int().positive().max(100).default(20),
					order: z.enum(['asc', 'desc']).default('desc'),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								cursor: z.iso.datetime().nullish(),
								data: z.array(SelectArticlesSchema),
								error: z.null(),
							}),
						},
					},
					description: 'All news articles',
				},
				400: {
					content: {
						'application/json': {
							schema: z.object({
								cursor: z.null(),
								data: z.null(),
								error: z.object({
									message: z.string(),
								}),
							}),
						},
					},
					description: 'Invalid request parameters',
				},
			},
			tags: ['News'],
		}),
		async (c) => {
			const { cursor, limit, order } = c.req.valid('query');

			const db = getDb(c.env.DB);
			const isAsc = order === 'asc';

			const filters = [
				cursor &&
					(isAsc
						? gt(schema.articles.publishedAt, new Date(cursor))
						: lt(schema.articles.publishedAt, new Date(cursor))),
			].filter((v) => !!v);

			const articles = await db
				.select({
					id: schema.articles.id,
					publishedAt: schema.articles.publishedAt,
					regionCode: schema.articles.regionCode,
					regionName: schema.articles.regionName,
					title: schema.articles.title,
					url: schema.articles.url,
				})
				.from(schema.articles)
				.where(filters.length > 0 ? and(...filters) : undefined)
				.orderBy(
					isAsc
						? asc(schema.articles.publishedAt)
						: desc(schema.articles.publishedAt),
					isAsc ? asc(schema.articles.id) : desc(schema.articles.id),
				)
				.limit(limit);

			const nextCursor =
				articles.length === limit
					? articles[articles.length - 1].publishedAt
					: null;

			return c.json(
				{
					cursor: nextCursor,
					data: articles,
					error: null,
				},
				200,
			);
		},
		(result, c) => {
			if (!result.success)
				return c.json(
					{
						cursor: null,
						data: null,
						error: {
							message: z.prettifyError(result.error),
						},
					},
					400,
				);
		},
	)

	// GET /news/:id
	.openapi(
		createRoute({
			method: 'get',
			path: '/news/:id',
			request: {
				params: z.object({
					id: z.coerce.number().int().positive(),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: SelectArticlesSchema.nullable().openapi({
									example: {},
								}),
								error: z.null(),
							}),
						},
					},
					description: 'A single news article by ID',
				},
				400: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.object({
									message: z.string(),
								}),
							}),
						},
					},
					description: 'Invalid request parameters',
				},
				404: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.object({
									message: z.string().openapi({
										example: 'Not Found',
									}),
								}),
							}),
						},
					},
					description: 'No news article found',
				},
			},
			tags: ['News'],
		}),
		async (c) => {
			const { id } = c.req.valid('param');

			const db = getDb(c.env.DB);

			const articles = await db
				.select({
					id: schema.articles.id,
					publishedAt: schema.articles.publishedAt,
					regionCode: schema.articles.regionCode,
					regionName: schema.articles.regionName,
					title: schema.articles.title,
					url: schema.articles.url,
				})
				.from(schema.articles)
				.where(eq(schema.articles.id, id));

			if (articles.length === 1)
				return c.json(
					{
						data: articles[0],
						error: null,
					},
					200,
				);

			return c.json(
				{
					data: null,
					error: {
						message: 'Not Found',
					},
				},
				404,
			);
		},
	)

	.doc('/spec.json', (c) => ({
		info: {
			description: 'Unofficial VLR.gg API',
			title: 'API | VLR.gg',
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
			pageTitle: 'API | VLR.gg',
			showToolbar: c.env.ENVIRONMENT === 'production' ? 'never' : undefined,
			theme: 'saturn',
			title: 'API | VLR.gg',
			url: '/spec.json',
		})),
	);
