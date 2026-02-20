import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { MATCH_STATUSES } from '@valor/database';
import { Result } from 'better-result';
import { and, asc, desc, eq, lt, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';

import { RouteTag } from '~/constants';
import { db } from '~/db';
import { matches, matchMaps, playerMatchMapStats } from '~/db/schema';
import {
	MatchDetailSchema,
	MatchListItemSchema,
	SelectEventSchema,
	SelectMatchSchema,
} from '~/db/zod';
import { bearerAuth } from '~/middleware/bearer-auth';
import { rateLimit } from '~/middleware/rate-limit';
import { CursorErrorResponseSchema, ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { scheduleMatches } from '~/utils/matches';

export const listMatchesRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [rateLimit()],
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
							data: z.array(MatchListItemSchema),
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
			500: {
				content: {
					'application/json': {
						schema: CursorErrorResponseSchema,
					},
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.MATCHES],
	}),
	async (c) => {
		const { cursor, eventId, limit, status } = c.req.valid('query');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(matches.id, cursor));
		if (status) conditions.push(eq(matches.status, status));
		if (eventId) conditions.push(eq(matches.eventId, eventId));

		const result = await Result.tryPromise(() =>
			db.query.matches.findMany({
				columns: {
					createdAt: false,
					eventId: false,
					team1Id: false,
					team2Id: false,
					updatedAt: false,
				},
				limit: limit + 1,
				orderBy: [desc(matches.id)],
				where: conditions.length > 0 ? and(...conditions) : undefined,
				with: {
					event: {
						columns: {
							id: true,
							logo: true,
							title: true,
						},
					},
					team1: {
						columns: {
							id: true,
							logo: true,
							name: true,
						},
					},
					team2: {
						columns: {
							id: true,
							logo: true,
							name: true,
						},
					},
				},
			}),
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
		middleware: [rateLimit()],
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
							data: MatchDetailSchema,
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
			404: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Match Not Found',
			},
			500: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.MATCHES],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const result = await Result.tryPromise(() =>
			db.query.matches.findFirst({
				columns: {
					createdAt: false,
					eventId: false,
					team1Id: false,
					team2Id: false,
					updatedAt: false,
				},
				where: eq(matches.id, id),
				with: {
					event: {
						columns: {
							id: true,
							logo: true,
							title: true,
						},
					},
					maps: {
						columns: {
							createdAt: false,
							matchId: false,
							updatedAt: false,
						},
						orderBy: [asc(matchMaps.mapNumber)],
						with: {
							playerStats: {
								columns: {
									createdAt: false,
									mapId: false,
									updatedAt: false,
								},
								orderBy: [desc(playerMatchMapStats.acs)],
								with: {
									player: {
										columns: {
											id: true,
											name: true,
										},
									},
								},
							},
						},
					},
					team1: {
						columns: {
							id: true,
							logo: true,
							name: true,
						},
					},
					team2: {
						columns: {
							id: true,
							logo: true,
							name: true,
						},
					},
				},
			}),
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

		const match = result.value;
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

export const trackMatchesRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'post',
		middleware: [bearerAuth()],
		path: '/matches/track',
		responses: {
			401: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Missing or invalid Authorization header',
			},
			403: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Invalid token',
			},
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.object({
								failed: z.number(),
								live: z.number(),
								total: z.number(),
								upcoming: z.number(),
							}),
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
			500: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.MATCHES],
	}),
	async (c) => {
		try {
			const result = await scheduleMatches(c.env);

			return c.json(
				{
					data: result,
					error: null,
				},
				200,
			);
		} catch (err) {
			console.error('Failed to schedule matches:', err);
			return c.json(
				{
					data: null,
					error: {
						message: 'Failed to schedule match tracking',
					},
				},
				500,
			);
		}
	},
);
