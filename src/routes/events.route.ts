import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { EVENT_STATUSES } from '@valor/database';
import { Result } from 'better-result';
import { and, desc, eq, lt, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';

import { RouteTag } from '~/constants';
import { events } from '~/db/schema';
import { SelectEventSchema } from '~/db/zod';
import { db } from '~/middleware/db';
import { rateLimit } from '~/middleware/rate-limit';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

export const listEventsRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [db(), rateLimit()],
		path: '/events',
		request: {
			query: z.object({
				cursor: z.coerce.number().positive().optional().openapi({
					description: 'Cursor for pagination (Event ID)',
					example: 1234,
				}),
				limit: z.coerce.number().int().min(1).max(100).default(25).openapi({
					description: 'Number of results per page',
					example: 25,
				}),
				region: z.string().optional().openapi({
					description: 'Filter by region',
					example: 'North America',
				}),
				status: z.enum(EVENT_STATUSES).optional().openapi({
					description: 'Filter by event status',
				}),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							cursor: z.number().nullable(),
							data: z.array(SelectEventSchema),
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
		tags: [RouteTag.EVENTS],
	}),
	async (c) => {
		const { cursor, limit, region, status } = c.req.valid('query');
		const db = c.get('db');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(events.id, cursor));
		if (status) conditions.push(eq(events.status, status));
		if (region) conditions.push(eq(events.region, region));

		const result = await Result.tryPromise(() =>
			db
				.select({
					dateEnd: events.dateEnd,
					dateStart: events.dateStart,
					id: events.id,
					logo: events.logo,
					prize: events.prize,
					region: events.region,
					status: events.status,
					tier: events.tier,
					title: events.title,
					url: events.url,
				})
				.from(events)
				.where(conditions.length > 0 ? and(...conditions) : undefined)
				.orderBy(desc(events.id))
				.limit(limit + 1),
		);
		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					cursor: null,
					data: null,
					error: {
						message: 'Failed to fetch events',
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

export const getEventRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [db(), rateLimit()],
		path: '/events/{id}',
		request: {
			params: z.object({
				id: z.coerce.number().pipe(SelectEventSchema.shape.id),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: SelectEventSchema,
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
				description: 'Event Not Found',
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
		tags: [RouteTag.EVENTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const result = await Result.tryPromise(() =>
			db
				.select({
					dateEnd: events.dateEnd,
					dateStart: events.dateStart,
					id: events.id,
					logo: events.logo,
					prize: events.prize,
					region: events.region,
					status: events.status,
					tier: events.tier,
					title: events.title,
					url: events.url,
				})
				.from(events)
				.where(eq(events.id, id))
				.limit(1),
		);
		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: {
						message: 'Failed to fetch event',
					},
				},
				500,
			);
		}

		const [event] = result.value;
		if (!event)
			return c.json(
				{
					data: null,
					error: {
						message: 'Event not found',
					},
				},
				404,
			);

		return c.json(
			{
				data: event,
				error: null,
			},
			200,
		);
	},
);
