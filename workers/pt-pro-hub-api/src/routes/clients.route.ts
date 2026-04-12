import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	ClientIdParamSchema,
	CreateClientSchema,
	ListClientsQuerySchema,
	UpdateClientSchema,
} from '@pt-pro-hub/validators/client';
import { Result } from 'better-result';
import { and, eq, lt, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { clients } from '~/db/schema';
import { CursorErrorResponseSchema, ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const listClientsRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/clients',
		request: {
			query: ListClientsQuerySchema,
		},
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
					'application/json': {
						schema: CursorErrorResponseSchema,
					},
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.CLIENTS],
	}),
	async (c) => {
		const { cursor, limit, status } = c.req.valid('query');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(clients.id, cursor));
		if (status) conditions.push(eq(clients.status, status));

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.select()
				.from(clients)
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
					error: { message: 'Failed to fetch clients' },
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

export const getClientRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/clients/{id}',
		request: {
			params: ClientIdParamSchema,
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.any(),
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
				description: 'Client Not Found',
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
		tags: [RouteTag.CLIENTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const result = await Result.tryPromise(() =>
			c.var.tenantDb.select().from(clients).where(eq(clients.id, id)).get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to fetch client' },
				},
				500,
			);
		}

		if (!result.value) {
			return c.json(
				{
					data: null,
					error: { message: 'Client not found' },
				},
				404,
			);
		}

		return c.json({ data: result.value, error: null }, 200);
	},
);

export const createClientRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'post',
		path: '/clients',
		request: {
			body: {
				content: {
					'application/json': {
						schema: CreateClientSchema,
					},
				},
			},
		},
		responses: {
			201: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.any(),
							error: z.null(),
						}),
					},
				},
				description: 'Client Created',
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
		tags: [RouteTag.CLIENTS],
	}),
	async (c) => {
		const body = c.req.valid('json');
		const user = c.var.user;

		const id = generateId('client');
		const now = new Date();

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.insert(clients)
				.values({
					...body,
					createdAt: now,
					id,
					trainerId: user?.id ?? 'system',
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
					error: { message: 'Failed to create client' },
				},
				500,
			);
		}

		return c.json({ data: result.value, error: null }, 201);
	},
);

export const updateClientRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'patch',
		path: '/clients/{id}',
		request: {
			body: {
				content: {
					'application/json': {
						schema: UpdateClientSchema,
					},
				},
			},
			params: ClientIdParamSchema,
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.any(),
							error: z.null(),
						}),
					},
				},
				description: 'Client Updated',
			},
			404: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Client Not Found',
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
		tags: [RouteTag.CLIENTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const body = c.req.valid('json');

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.update(clients)
				.set({ ...body, updatedAt: new Date() })
				.where(eq(clients.id, id))
				.returning()
				.get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to update client' },
				},
				500,
			);
		}

		if (!result.value) {
			return c.json(
				{
					data: null,
					error: { message: 'Client not found' },
				},
				404,
			);
		}

		return c.json({ data: result.value, error: null }, 200);
	},
);

export const deleteClientRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'delete',
		path: '/clients/{id}',
		request: {
			params: ClientIdParamSchema,
		},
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
				description: 'Client Archived',
			},
			404: {
				content: {
					'application/json': {
						schema: ErrorResponseSchema,
					},
				},
				description: 'Client Not Found',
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
		tags: [RouteTag.CLIENTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		// Soft delete: set status to archived
		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.update(clients)
				.set({ status: 'archived', updatedAt: new Date() })
				.where(eq(clients.id, id))
				.returning()
				.get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to archive client' },
				},
				500,
			);
		}

		if (!result.value) {
			return c.json(
				{
					data: null,
					error: { message: 'Client not found' },
				},
				404,
			);
		}

		return c.json({ data: null, error: null }, 200);
	},
);
