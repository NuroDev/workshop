import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateHabitSchema,
	HabitClientParamSchema,
	HabitIdParamSchema,
	LogHabitSchema,
	UpdateHabitSchema,
} from '@pt-pro-hub/validators/habit';
import { Result } from 'better-result';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { habitLogs, habits } from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const habitsRoute = new OpenAPIHono<Context>({ defaultHook })
	// ── CRUD ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/habits',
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
			tags: [RouteTag.HABITS],
		}),
		async (c) => {
			const rows = await c.var.tenantDb.select().from(habits).all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/habits',
			request: {
				body: {
					content: { 'application/json': { schema: CreateHabitSchema } },
				},
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Habit Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.HABITS],
		}),
		async (c) => {
			const body = c.req.valid('json');
			const now = new Date();

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(habits)
					.values({
						...body,
						createdAt: now,
						id: generateId('habit'),
						updatedAt: now,
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to create habit' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	.openapi(
		createRoute({
			method: 'patch',
			path: '/habits/{id}',
			request: {
				body: {
					content: { 'application/json': { schema: UpdateHabitSchema } },
				},
				params: HabitIdParamSchema,
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Habit Updated',
				},
				404: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Habit Not Found',
				},
			},
			tags: [RouteTag.HABITS],
		}),
		async (c) => {
			const { id } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await c.var.tenantDb
				.update(habits)
				.set({ ...body, updatedAt: new Date() })
				.where(eq(habits.id, id))
				.returning()
				.get();

			if (!result) {
				return c.json({ data: null, error: { message: 'Habit not found' } }, 404);
			}

			return c.json({ data: result, error: null }, 200);
		},
	)

	// ── Daily habit logging ──

	.openapi(
		createRoute({
			method: 'post',
			path: '/habits/{id}/log',
			request: {
				body: {
					content: { 'application/json': { schema: LogHabitSchema } },
				},
				params: HabitIdParamSchema,
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Habit Log Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.HABITS],
		}),
		async (c) => {
			const { id: habitId } = c.req.valid('param');
			const body = c.req.valid('json');

			// Upsert: update if log exists for this habit+date, insert otherwise
			const existing = await c.var.tenantDb
				.select()
				.from(habitLogs)
				.where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.date, body.date)))
				.get();

			if (existing) {
				const updated = await c.var.tenantDb
					.update(habitLogs)
					.set({ completed: body.completed })
					.where(eq(habitLogs.id, existing.id))
					.returning()
					.get();
				return c.json({ data: updated, error: null }, 201);
			}

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(habitLogs)
					.values({
						...body,
						habitId,
						id: generateId('habit'),
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to log habit' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// ── Streaks ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/habits/{clientId}/streaks',
			request: { params: HabitClientParamSchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: [RouteTag.HABITS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');

			// Get all habits for this client with their logs
			const clientHabits = await c.var.tenantDb
				.select()
				.from(habits)
				.where(eq(habits.clientId, clientId))
				.all();

			const streakData = [];
			for (const habit of clientHabits) {
				const logs = await c.var.tenantDb
					.select()
					.from(habitLogs)
					.where(
						and(
							eq(habitLogs.habitId, habit.id),
							eq(habitLogs.completed, true),
						),
					)
					.all();

				// Calculate current streak
				const sortedDates = logs
					.map((l) => l.date)
					.sort()
					.reverse();

				let currentStreak = 0;
				const today = new Date().toISOString().split('T')[0]!;
				let checkDate = today;

				for (const date of sortedDates) {
					if (date === checkDate) {
						currentStreak++;
						// Move to previous day
						const d = new Date(checkDate);
						d.setDate(d.getDate() - 1);
						checkDate = d.toISOString().split('T')[0]!;
					} else {
						break;
					}
				}

				streakData.push({
					currentStreak,
					habitId: habit.id,
					habitName: habit.name,
					totalCompleted: logs.length,
				});
			}

			return c.json({ data: streakData, error: null }, 200);
		},
	)

	// ── Compliance ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/habits/{clientId}/compliance',
			request: { params: HabitClientParamSchema },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: [RouteTag.HABITS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');

			const clientHabits = await c.var.tenantDb
				.select()
				.from(habits)
				.where(and(eq(habits.clientId, clientId), eq(habits.isActive, true)))
				.all();

			// Get last 7 days of logs
			const sevenDaysAgo = new Date();
			sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
			const startDate = sevenDaysAgo.toISOString().split('T')[0]!;

			let totalExpected = 0;
			let totalCompleted = 0;

			for (const habit of clientHabits) {
				const logs = await c.var.tenantDb
					.select()
					.from(habitLogs)
					.where(eq(habitLogs.habitId, habit.id))
					.all();

				const recentLogs = logs.filter((l) => l.date >= startDate);
				totalExpected += 7; // 7 days
				totalCompleted += recentLogs.filter((l) => l.completed).length;
			}

			const complianceRate =
				totalExpected > 0
					? Math.round((totalCompleted / totalExpected) * 100)
					: 0;

			return c.json(
				{
					data: {
						complianceRate,
						period: '7d',
						totalCompleted,
						totalExpected,
						totalHabits: clientHabits.length,
					},
					error: null,
				},
				200,
			);
		},
	);
