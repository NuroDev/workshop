import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateSessionSchema,
	ListSessionsQuerySchema,
	SessionIdParamSchema,
	UpdateSessionSchema,
} from '@pt-pro-hub/validators/session';
import { Result } from 'better-result';
import { and, eq, gte, lt, lte, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { sessions } from '~/db/schema';
import { CursorErrorResponseSchema, ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const listSessionsRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/sessions',
		request: { query: ListSessionsQuerySchema },
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							cursor: z.string().nullable(),
							data: z.array(z.any()),
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
			500: {
				content: {
					'application/json': { schema: CursorErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.SESSIONS],
	}),
	async (c) => {
		const { clientId, cursor, from, limit, status, to } = c.req.valid('query');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(sessions.id, cursor));
		if (status) conditions.push(eq(sessions.status, status));
		if (clientId) conditions.push(eq(sessions.clientId, clientId));
		if (from) conditions.push(gte(sessions.scheduledAt, from));
		if (to) conditions.push(lte(sessions.scheduledAt, to));

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.select()
				.from(sessions)
				.where(conditions.length > 0 ? and(...conditions) : undefined)
				.limit(limit + 1)
				.all(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					cursor: null,
					data: null,
					error: { message: 'Failed to fetch sessions' },
				},
				500,
			);
		}

		const rows = result.value;
		let nextCursor: string | null = null;
		if (rows.length > limit) {
			rows.pop();
			nextCursor = rows.at(-1)?.id ?? null;
		}

		return c.json({ cursor: nextCursor, data: rows, error: null }, 200);
	},
);

export const getSessionRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/sessions/{id}',
		request: { params: SessionIdParamSchema },
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({ data: z.any(), error: z.null() }),
					},
				},
				description: 'Successful Response',
			},
			404: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Session Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.SESSIONS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const result = await Result.tryPromise(() =>
			c.var.tenantDb.select().from(sessions).where(eq(sessions.id, id)).get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{ data: null, error: { message: 'Failed to fetch session' } },
				500,
			);
		}

		if (!result.value) {
			return c.json({ data: null, error: { message: 'Session not found' } }, 404);
		}

		return c.json({ data: result.value, error: null }, 200);
	},
);

export const createSessionRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'post',
		path: '/sessions',
		request: {
			body: {
				content: {
					'application/json': { schema: CreateSessionSchema },
				},
			},
		},
		responses: {
			201: {
				content: {
					'application/json': {
						schema: z.object({ data: z.any(), error: z.null() }),
					},
				},
				description: 'Session Created',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.SESSIONS],
	}),
	async (c) => {
		const body = c.req.valid('json');
		const id = generateId('session');
		const now = new Date();

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.insert(sessions)
				.values({
					...body,
					createdAt: now,
					id,
					trainerId: c.var.user?.id ?? 'system',
					updatedAt: now,
				})
				.returning()
				.get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to create session' },
				},
				500,
			);
		}

		return c.json({ data: result.value, error: null }, 201);
	},
);

export const updateSessionRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'patch',
		path: '/sessions/{id}',
		request: {
			body: {
				content: {
					'application/json': { schema: UpdateSessionSchema },
				},
			},
			params: SessionIdParamSchema,
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({ data: z.any(), error: z.null() }),
					},
				},
				description: 'Session Updated',
			},
			404: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Session Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.SESSIONS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const body = c.req.valid('json');

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.update(sessions)
				.set({ ...body, updatedAt: new Date() })
				.where(eq(sessions.id, id))
				.returning()
				.get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to update session' },
				},
				500,
			);
		}

		if (!result.value) {
			return c.json({ data: null, error: { message: 'Session not found' } }, 404);
		}

		return c.json({ data: result.value, error: null }, 200);
	},
);
