import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateExerciseLogSchema,
	CreateMeasurementSchema,
	CreateProgressPhotoSchema,
	ProgressClientParamSchema,
} from '@pt-pro-hub/validators/progress';
import { Result } from 'better-result';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import {
	bodyMeasurements,
	exerciseLogs,
	personalRecords,
	progressPhotos,
} from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const progressRoute = new OpenAPIHono<Context>({ defaultHook })
	// ── Body measurements ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/progress/{clientId}/measurements',
			request: { params: ProgressClientParamSchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.array(z.any()), error: z.null() }),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: [RouteTag.PROGRESS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const rows = await c.var.tenantDb
				.select()
				.from(bodyMeasurements)
				.where(eq(bodyMeasurements.clientId, clientId))
				.all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/progress/{clientId}/measurements',
			request: {
				body: {
					content: {
						'application/json': { schema: CreateMeasurementSchema },
					},
				},
				params: ProgressClientParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Measurement Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.PROGRESS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(bodyMeasurements)
					.values({
						...body,
						clientId,
						createdAt: new Date(),
						id: generateId('measurement'),
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: { message: 'Failed to create measurement' },
					},
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Progress photos ──

	.openapi(
		createRoute({
			method: 'post',
			path: '/progress/{clientId}/photos',
			request: {
				body: {
					content: {
						'application/json': { schema: CreateProgressPhotoSchema },
					},
				},
				params: ProgressClientParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Photo Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.PROGRESS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(progressPhotos)
					.values({
						...body,
						clientId,
						createdAt: new Date(),
						id: generateId('photo'),
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to create photo' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Exercise logs ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/progress/{clientId}/exercise-logs',
			request: { params: ProgressClientParamSchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.array(z.any()), error: z.null() }),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: [RouteTag.PROGRESS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const rows = await c.var.tenantDb
				.select()
				.from(exerciseLogs)
				.where(eq(exerciseLogs.clientId, clientId))
				.all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/progress/{clientId}/exercise-logs',
			request: {
				body: {
					content: {
						'application/json': { schema: CreateExerciseLogSchema },
					},
				},
				params: ProgressClientParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Exercise Log Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.PROGRESS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(exerciseLogs)
					.values({
						...body,
						clientId,
						createdAt: new Date(),
						id: generateId('record'),
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: { message: 'Failed to create exercise log' },
					},
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Personal records ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/progress/{clientId}/prs',
			request: { params: ProgressClientParamSchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.array(z.any()), error: z.null() }),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: [RouteTag.PROGRESS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const rows = await c.var.tenantDb
				.select()
				.from(personalRecords)
				.where(eq(personalRecords.clientId, clientId))
				.all();
			return c.json({ data: rows, error: null }, 200);
		},
	);
