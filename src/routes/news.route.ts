import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { Result } from 'better-result';
import { and, desc, eq, lt, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';

import { RouteTag } from '~/constants';
import { news } from '~/db/schema';
import { SelectNewsSchema } from '~/db/zod';
import { db } from '~/middleware/db';
import { rateLimit } from '~/middleware/rate-limit';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

export const listNewsRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [db(), rateLimit()],
		path: '/news',
		request: {
			query: z.object({
				cursor: z.coerce.number().positive().optional().openapi({
					description: 'Cursor for pagination (News ID)',
					example: 5678,
				}),
				limit: z.coerce.number().int().min(1).max(100).default(25).openapi({
					description: 'Number of results per page',
					example: 25,
				}),
				region: z.string().optional().openapi({
					description: 'Filter by region',
					example: 'North America',
				}),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							cursor: z.number().nullable(),
							data: z.array(SelectNewsSchema),
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
			500: {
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
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.NEWS],
	}),
	async (c) => {
		const { cursor, limit, region } = c.req.valid('query');
		const db = c.get('db');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(news.id, cursor));
		if (region) conditions.push(eq(news.region, region));

		const result = await Result.tryPromise(() =>
			db
				.select({
					id: news.id,
					publishedAt: news.publishedAt,
					region: news.region,
					title: news.title,
					url: news.url,
				})
				.from(news)
				.where(conditions.length > 0 ? and(...conditions) : undefined)
				.orderBy(desc(news.id))
				.limit(limit + 1),
		);
		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					cursor: null,
					data: null,
					error: {
						message: 'Failed to fetch news',
					},
				},
				500,
			);
		}

		const rows = result.value;
		let nextCursor: number | null = null;
		if (rows.length > limit) {
			rows.pop();
			nextCursor = rows.at(-1)?.id ?? null;
		}

		return c.json(
			{
				cursor: nextCursor,
				data: rows,
				error: null,
			},
			200,
		);
	},
);

export const getNewsRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [db(), rateLimit()],
		path: '/news/{id}',
		request: {
			params: z.object({
				id: z.coerce.number().pipe(SelectNewsSchema.shape.id),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: SelectNewsSchema,
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
			404: {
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
				description: 'News Article Not Found',
			},
			500: {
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
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.NEWS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const result = await Result.tryPromise(() =>
			db
				.select({
					id: news.id,
					publishedAt: news.publishedAt,
					region: news.region,
					title: news.title,
					url: news.url,
				})
				.from(news)
				.where(eq(news.id, id))
				.limit(1),
		);
		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: {
						message: 'Failed to fetch news article',
					},
				},
				500,
			);
		}

		const [article] = result.value;
		if (!article)
			return c.json(
				{
					data: null,
					error: {
						message: 'News article not found',
					},
				},
				404,
			);

		return c.json(
			{
				data: article,
				error: null,
			},
			200,
		);
	},
);
