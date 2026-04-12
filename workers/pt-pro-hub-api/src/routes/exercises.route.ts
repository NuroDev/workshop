import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateExerciseSchema,
	ExerciseIdParamSchema,
	ListExercisesQuerySchema,
	UpdateExerciseSchema,
} from '@pt-pro-hub/validators/exercise';
import { Result } from 'better-result';
import { and, eq, like, lt, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { exercises } from '~/db/schema';
import { CursorErrorResponseSchema, ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const listExercisesRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/exercises',
		request: { query: ListExercisesQuerySchema },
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
		tags: [RouteTag.EXERCISES],
	}),
	async (c) => {
		const { category, cursor, limit, muscleGroup, search } = c.req.valid('query');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(exercises.id, cursor));
		if (category) conditions.push(eq(exercises.category, category));
		if (muscleGroup) conditions.push(eq(exercises.primaryMuscleGroup, muscleGroup));
		if (search) conditions.push(like(exercises.name, `%${search}%`));

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.select()
				.from(exercises)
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
					error: { message: 'Failed to fetch exercises' },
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

export const getExerciseRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/exercises/{id}',
		request: { params: ExerciseIdParamSchema },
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
				description: 'Exercise Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.EXERCISES],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const result = await Result.tryPromise(() =>
			c.var.tenantDb.select().from(exercises).where(eq(exercises.id, id)).get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{ data: null, error: { message: 'Failed to fetch exercise' } },
				500,
			);
		}

		if (!result.value) {
			return c.json({ data: null, error: { message: 'Exercise not found' } }, 404);
		}

		return c.json({ data: result.value, error: null }, 200);
	},
);

export const createExerciseRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'post',
		path: '/exercises',
		request: {
			body: {
				content: {
					'application/json': { schema: CreateExerciseSchema },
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
				description: 'Exercise Created',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.EXERCISES],
	}),
	async (c) => {
		const body = c.req.valid('json');
		const id = generateId('exercise');
		const now = new Date();

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.insert(exercises)
				.values({
					...body,
					createdAt: now,
					createdBy: c.var.user?.id,
					id,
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
					error: { message: 'Failed to create exercise' },
				},
				500,
			);
		}

		return c.json({ data: result.value, error: null }, 201);
	},
);

export const updateExerciseRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'patch',
		path: '/exercises/{id}',
		request: {
			body: {
				content: {
					'application/json': { schema: UpdateExerciseSchema },
				},
			},
			params: ExerciseIdParamSchema,
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({ data: z.any(), error: z.null() }),
					},
				},
				description: 'Exercise Updated',
			},
			404: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Exercise Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.EXERCISES],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const body = c.req.valid('json');

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.update(exercises)
				.set({ ...body, updatedAt: new Date() })
				.where(eq(exercises.id, id))
				.returning()
				.get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to update exercise' },
				},
				500,
			);
		}

		if (!result.value) {
			return c.json({ data: null, error: { message: 'Exercise not found' } }, 404);
		}

		return c.json({ data: result.value, error: null }, 200);
	},
);

export const deleteExerciseRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'delete',
		path: '/exercises/{id}',
		request: { params: ExerciseIdParamSchema },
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
				description: 'Exercise Deleted',
			},
			404: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Exercise Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.EXERCISES],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const existing = await c.var.tenantDb
			.select({ id: exercises.id })
			.from(exercises)
			.where(eq(exercises.id, id))
			.get();

		if (!existing) {
			return c.json({ data: null, error: { message: 'Exercise not found' } }, 404);
		}

		await c.var.tenantDb.delete(exercises).where(eq(exercises.id, id)).run();

		return c.json({ data: null, error: null }, 200);
	},
);
