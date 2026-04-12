import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	NutritionClientParamSchema,
	CreateDailyMacroLogSchema,
	CreateMacroTargetSchema,
	CreateMealPlanSchema,
	CreateSupplementSchema,
} from '@pt-pro-hub/validators/nutrition';
import { Result } from 'better-result';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import {
	dailyMacroLogs,
	macroTargets,
	mealItems,
	mealPlans,
	meals,
	supplements,
} from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const nutritionRoute = new OpenAPIHono<Context>({ defaultHook })
	// ── Macro targets ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/nutrition/macro-targets/{clientId}',
			request: { params: NutritionClientParamSchema },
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
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const rows = await c.var.tenantDb
				.select()
				.from(macroTargets)
				.where(eq(macroTargets.clientId, clientId))
				.all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/nutrition/macro-targets/{clientId}',
			request: {
				body: {
					content: { 'application/json': { schema: CreateMacroTargetSchema } },
				},
				params: NutritionClientParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Macro Target Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const body = c.req.valid('json');
			const now = new Date();

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(macroTargets)
					.values({
						...body,
						clientId,
						createdAt: now,
						id: generateId('measurement'),
						updatedAt: now,
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to create macro target' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Daily macro logs ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/nutrition/daily-log/{clientId}',
			request: { params: NutritionClientParamSchema },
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
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const rows = await c.var.tenantDb
				.select()
				.from(dailyMacroLogs)
				.where(eq(dailyMacroLogs.clientId, clientId))
				.all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/nutrition/daily-log/{clientId}',
			request: {
				body: {
					content: {
						'application/json': { schema: CreateDailyMacroLogSchema },
					},
				},
				params: NutritionClientParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Daily Log Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(dailyMacroLogs)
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
					{ data: null, error: { message: 'Failed to create daily log' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Meal plans ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/nutrition/meal-plans',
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
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const rows = await c.var.tenantDb.select().from(mealPlans).all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/nutrition/meal-plans',
			request: {
				body: {
					content: { 'application/json': { schema: CreateMealPlanSchema } },
				},
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Meal Plan Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const { meals: mealsInput, ...planData } = c.req.valid('json');
			const planId = generateId('mealPlan');
			const now = new Date();

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(mealPlans)
					.values({
						...planData,
						clientId: planData.clientId ?? 'unassigned',
						createdAt: now,
						createdBy: c.var.user?.id,
						id: planId,
						updatedAt: now,
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to create meal plan' } },
					500,
				);
			}

			// Insert meals and items if provided
			if (mealsInput) {
				for (const meal of mealsInput) {
					const mealId = generateId('meal');
					const { items, ...mealData } = meal;

					await c.var.tenantDb
						.insert(meals)
						.values({ ...mealData, id: mealId, mealPlanId: planId })
						.run();

					if (items) {
						for (const item of items) {
							await c.var.tenantDb
								.insert(mealItems)
								.values({
									...item,
									id: generateId('mealItem'),
									mealId,
								})
								.run();
						}
					}
				}
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Supplements ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/nutrition/supplements/{clientId}',
			request: { params: NutritionClientParamSchema },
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
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const rows = await c.var.tenantDb
				.select()
				.from(supplements)
				.where(eq(supplements.clientId, clientId))
				.all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/nutrition/supplements/{clientId}',
			request: {
				body: {
					content: { 'application/json': { schema: CreateSupplementSchema } },
				},
				params: NutritionClientParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Supplement Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.NUTRITION],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(supplements)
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
					{ data: null, error: { message: 'Failed to create supplement' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	);
