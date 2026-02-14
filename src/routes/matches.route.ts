import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { MATCH_STATUSES } from '@valor/database';
import { Result } from 'better-result';
import { and, desc, eq, lt, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';

import { RouteTag } from '~/constants';
import { matches } from '~/db/schema';
import { SelectEventSchema, SelectMatchSchema } from '~/db/zod';
import { db } from '~/middleware/db';
import { rateLimit } from '~/middleware/rate-limit';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

export const listMatchesRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [db(), rateLimit()],
		path: '/matches',
		request: {
			query: z.object({
				cursor: z.coerce.number().positive().optional().openapi({
					description: 'Cursor for pagination (Match ID)',
					example: 596_408,
				}),
				eventId: z.coerce.number().pipe(SelectEventSchema.shape.id).optional(),
				limit: z.coerce.number().int().min(1).max(100).default(25).openapi({
					description: 'Number of results per page',
					example: 25,
				}),
				status: z.enum(MATCH_STATUSES).optional().openapi({
					description: 'Filter by match status',
				}),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							cursor: z.number().nullable(),
							data: z.array(SelectMatchSchema),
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
		tags: [RouteTag.MATCHES],
	}),
	async (c) => {
		const { cursor, eventId, limit, status } = c.req.valid('query');
		const db = c.get('db');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(matches.id, cursor));
		if (status) conditions.push(eq(matches.status, status));
		if (eventId) conditions.push(eq(matches.eventId, eventId));

		const result = await Result.tryPromise(() =>
			db
				.select({
					bestOf: matches.bestOf,
					eventId: matches.eventId,
					id: matches.id,
					patch: matches.patch,
					scheduledAt: matches.scheduledAt,
					scoreTeam1: matches.scoreTeam1,
					scoreTeam2: matches.scoreTeam2,
					status: matches.status,
					team1Id: matches.team1Id,
					team2Id: matches.team2Id,
					url: matches.url,
				})
				.from(matches)
				.where(conditions.length > 0 ? and(...conditions) : undefined)
				.orderBy(desc(matches.id))
				.limit(limit + 1),
		);
		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					cursor: null,
					data: null,
					error: {
						message: 'Failed to fetch matches',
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

export const getMatchRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [db(), rateLimit()],
		path: '/matches/{id}',
		request: {
			params: z.object({
				id: z.coerce.number().pipe(SelectMatchSchema.shape.id),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: SelectMatchSchema,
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
				description: 'Match Not Found',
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
		tags: [RouteTag.MATCHES],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const result = await Result.tryPromise(() =>
			db
				.select({
					bestOf: matches.bestOf,
					eventId: matches.eventId,
					id: matches.id,
					patch: matches.patch,
					scheduledAt: matches.scheduledAt,
					scoreTeam1: matches.scoreTeam1,
					scoreTeam2: matches.scoreTeam2,
					status: matches.status,
					team1Id: matches.team1Id,
					team2Id: matches.team2Id,
					url: matches.url,
				})
				.from(matches)
				.where(eq(matches.id, id))
				.limit(1),
		);
		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: {
						message: 'Failed to fetch match',
					},
				},
				500,
			);
		}

		const match = result.value[0];
		if (!match)
			return c.json(
				{
					data: null,
					error: {
						message: 'Match not found',
					},
				},
				404,
			);

		return c.json(
			{
				data: match,
				error: null,
			},
			200,
		);
	},
);
