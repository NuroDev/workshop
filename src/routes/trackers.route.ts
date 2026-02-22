import { MATCH_STATUSES } from '@valor/database';
import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { getAgentByName } from 'agents';
import { Result } from 'better-result';
import { asc, desc, inArray } from 'drizzle-orm';
import { z } from 'zod';

import { RouteTag, TRACKER_MANAGER_INSTANCE_NAME } from '~/constants';
import { db } from '~/db';
import { matches, matchTeams } from '~/db/schema';
import { bearerAuth } from '~/middleware/bearer-auth';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

export const listTrackersRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [bearerAuth()],
		path: '/trackers',
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.array(
								z.object({
									id: z.number(),
									scheduledAt: z.string().nullable(),
									status: z.string().nullable(),
									teams: z.array(
										z
											.object({
												id: z.number(),
												logo: z.string().nullable(),
												name: z.string(),
												score: z.number().nullable(),
											})
											.nullable(),
									),
									updatedAt: z.string(),
									url: z.string(),
								}),
							),
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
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
			500: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.TRACKERS],
	}),
	async (c) => {
		const result = await Result.tryPromise(() =>
			db.query.matches.findMany({
				columns: {
					createdAt: false,
					eventId: false,
				},
				orderBy: [desc(matches.updatedAt)],
				where: inArray(matches.status, ['live', 'upcoming']),
				with: {
					teams: {
						orderBy: [asc(matchTeams.position)],
						with: {
							team: {
								columns: {
									id: true,
									logo: true,
									name: true,
								},
							},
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
					error: { message: 'Failed to fetch active trackers' },
				},
				500,
			);
		}

		return c.json(
			{
				data: result.value.map((row) => ({
					id: row.id,
					scheduledAt: row.scheduledAt ?? null,
					status: row.status,
					teams: [
						row.teams[0]
							? {
									...row.teams[0].team,
									score: row.teams[0].score,
								}
							: null,
						row.teams[1]
							? {
									...row.teams[1].team,
									score: row.teams[1].score,
								}
							: null,
					],
					updatedAt: row.updatedAt.toISOString(),
					url: row.url,
				})),
				error: null,
			},
			200,
		);
	},
);

export const registryRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'get',
		middleware: [bearerAuth()],
		path: '/trackers/registry',
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.array(
								z.object({
									lastReportedAt: z.number(),
									matchId: z.number(),
									slug: z.string(),
									startedAt: z.number(),
									status: z.enum(MATCH_STATUSES),
								}),
							),
							error: z.null(),
						}),
					},
				},
				description: 'Manager registry of active trackers',
			},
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
		},
		tags: [RouteTag.TRACKERS],
	}),
	async (c) => {
		const manager = await getAgentByName(
			c.env.TRACKER_MANAGER,
			TRACKER_MANAGER_INSTANCE_NAME,
		);
		const trackers = await manager.listTrackers();

		return c.json(
			{
				data: trackers.map((t) => ({
					lastReportedAt: t.lastReportedAt,
					matchId: t.matchId,
					slug: t.slug,
					startedAt: t.startedAt,
					status: t.status,
				})),
				error: null,
			},
			200,
		);
	},
);

export const startTrackerRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'post',
		middleware: [bearerAuth()],
		path: '/trackers/{id}',
		request: {
			body: {
				content: {
					'application/json': {
						schema: z.object({
							slug: z.string().openapi({
								description: 'Match slug for VLR.gg URL construction',
								example: 'sentinels-vs-cloud9-champions-tour',
							}),
						}),
					},
				},
				required: true,
			},
			params: z.object({
				id: z.coerce.number().positive().openapi({
					description: 'VLR.gg Match ID',
					example: 596408,
				}),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.object({
								matchId: z.number(),
								status: z.enum(['started', 'already_tracking']),
							}),
							error: z.null(),
						}),
					},
				},
				description: 'Tracker started successfully',
			},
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
			500: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.TRACKERS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const { slug } = c.req.valid('json');

		try {
			const manager = await getAgentByName(
				c.env.TRACKER_MANAGER,
				TRACKER_MANAGER_INSTANCE_NAME,
			);
			const status = await manager.trackMatch({
				id,
				slug,
				status: 'live',
				teams: [
					{ name: null, score: null },
					{ name: null, score: null },
				],
				url: `/${id}/${slug}`,
			});

			return c.json(
				{
					data: { matchId: id, status },
					error: null,
				},
				200,
			);
		} catch (err) {
			console.error(`Failed to start tracker for match ${id}:`, err);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to start tracker' },
				},
				500,
			);
		}
	},
);

export const stopTrackerRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'delete',
		middleware: [bearerAuth()],
		path: '/trackers/{id}',
		request: {
			params: z.object({
				id: z.coerce.number().positive().openapi({
					description: 'VLR.gg Match ID',
					example: 596408,
				}),
			}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.object({
								matchId: z.number(),
								status: z.enum(['stopped', 'not_found']),
							}),
							error: z.null(),
						}),
					},
				},
				description: 'Tracker stopped successfully',
			},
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
			500: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.TRACKERS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		try {
			const manager = await getAgentByName(
				c.env.TRACKER_MANAGER,
				TRACKER_MANAGER_INSTANCE_NAME,
			);
			const status = await manager.stopMatch(id);

			return c.json(
				{
					data: { matchId: id, status },
					error: null,
				},
				200,
			);
		} catch (err) {
			console.error(`Failed to stop tracker for match ${id}:`, err);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to stop tracker' },
				},
				500,
			);
		}
	},
);
