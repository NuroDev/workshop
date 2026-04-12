import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateWorkoutSchema,
	ListWorkoutsQuerySchema,
	UpdateWorkoutSchema,
	WorkoutIdParamSchema,
} from '@pt-pro-hub/validators/workout';
import { Result } from 'better-result';
import { and, eq, lt, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { workoutExercises, workoutSections, workouts } from '~/db/schema';
import { CursorErrorResponseSchema, ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const listWorkoutsRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/workouts',
		request: { query: ListWorkoutsQuerySchema },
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
		tags: [RouteTag.WORKOUTS],
	}),
	async (c) => {
		const { cursor, isTemplate, limit, type } = c.req.valid('query');

		const conditions = new Array<SQLWrapper>();
		if (cursor) conditions.push(lt(workouts.id, cursor));
		if (type) conditions.push(eq(workouts.type, type));
		if (isTemplate !== undefined)
			conditions.push(eq(workouts.isTemplate, isTemplate));

		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.select()
				.from(workouts)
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
					error: { message: 'Failed to fetch workouts' },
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

export const getWorkoutRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'get',
		path: '/workouts/{id}',
		request: { params: WorkoutIdParamSchema },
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
				description: 'Workout Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.WORKOUTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const workout = await c.var.tenantDb
			.select()
			.from(workouts)
			.where(eq(workouts.id, id))
			.get();

		if (!workout) {
			return c.json({ data: null, error: { message: 'Workout not found' } }, 404);
		}

		// Fetch sections with exercises
		const sections = await c.var.tenantDb
			.select()
			.from(workoutSections)
			.where(eq(workoutSections.workoutId, id))
			.all();

		const sectionIds = sections.map((s) => s.id);
		let exerciseRows: Array<typeof workoutExercises.$inferSelect> = [];

		if (sectionIds.length > 0) {
			// Fetch all exercises for all sections
			const allExercises = [];
			for (const sectionId of sectionIds) {
				const sectionExercises = await c.var.tenantDb
					.select()
					.from(workoutExercises)
					.where(eq(workoutExercises.sectionId, sectionId))
					.all();
				allExercises.push(...sectionExercises);
			}
			exerciseRows = allExercises;
		}

		// Group exercises by section
		const sectionsWithExercises = sections.map((section) => ({
			...section,
			exercises: exerciseRows.filter((e) => e.sectionId === section.id),
		}));

		return c.json(
			{
				data: { ...workout, sections: sectionsWithExercises },
				error: null,
			},
			200,
		);
	},
);

export const createWorkoutRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'post',
		path: '/workouts',
		request: {
			body: {
				content: {
					'application/json': { schema: CreateWorkoutSchema },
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
				description: 'Workout Created',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.WORKOUTS],
	}),
	async (c) => {
		const { sections: sectionsInput, ...workoutData } = c.req.valid('json');
		const workoutId = generateId('workout');
		const now = new Date();

		// Insert workout
		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.insert(workouts)
				.values({
					...workoutData,
					createdAt: now,
					createdBy: c.var.user?.id,
					id: workoutId,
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
					error: { message: 'Failed to create workout' },
				},
				500,
			);
		}

		// Insert sections and exercises if provided
		const createdSections = [];
		if (sectionsInput) {
			for (const section of sectionsInput) {
				const sectionId = generateId('section');
				const { exercises: exercisesInput, ...sectionData } = section;

				await c.var.tenantDb
					.insert(workoutSections)
					.values({
						...sectionData,
						id: sectionId,
						workoutId,
					})
					.run();

				const createdExercises = [];
				for (const exercise of exercisesInput) {
					const exerciseEntryId = generateId('workoutExercise');
					await c.var.tenantDb
						.insert(workoutExercises)
						.values({
							...exercise,
							id: exerciseEntryId,
							sectionId,
						})
						.run();
					createdExercises.push({
						...exercise,
						id: exerciseEntryId,
						sectionId,
					});
				}

				createdSections.push({
					...sectionData,
					exercises: createdExercises,
					id: sectionId,
					workoutId,
				});
			}
		}

		return c.json(
			{
				data: {
					...result.value,
					sections: createdSections,
				},
				error: null,
			},
			201,
		);
	},
);

export const updateWorkoutRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'patch',
		path: '/workouts/{id}',
		request: {
			body: {
				content: {
					'application/json': { schema: UpdateWorkoutSchema },
				},
			},
			params: WorkoutIdParamSchema,
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({ data: z.any(), error: z.null() }),
					},
				},
				description: 'Workout Updated',
			},
			404: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Workout Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.WORKOUTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');
		const { sections: sectionsInput, ...workoutData } = c.req.valid('json');

		// Update workout metadata
		const result = await Result.tryPromise(() =>
			c.var.tenantDb
				.update(workouts)
				.set({ ...workoutData, updatedAt: new Date() })
				.where(eq(workouts.id, id))
				.returning()
				.get(),
		);

		if (result.isErr()) {
			console.error(result.error);
			return c.json(
				{
					data: null,
					error: { message: 'Failed to update workout' },
				},
				500,
			);
		}

		if (!result.value) {
			return c.json({ data: null, error: { message: 'Workout not found' } }, 404);
		}

		// If sections provided, replace all sections and exercises
		if (sectionsInput) {
			// Delete existing sections (cascades to exercises)
			await c.var.tenantDb
				.delete(workoutSections)
				.where(eq(workoutSections.workoutId, id))
				.run();

			for (const section of sectionsInput) {
				const sectionId = generateId('section');
				const { exercises: exercisesInput, ...sectionData } = section;

				await c.var.tenantDb
					.insert(workoutSections)
					.values({ ...sectionData, id: sectionId, workoutId: id })
					.run();

				for (const exercise of exercisesInput) {
					await c.var.tenantDb
						.insert(workoutExercises)
						.values({
							...exercise,
							id: generateId('workoutExercise'),
							sectionId,
						})
						.run();
				}
			}
		}

		return c.json({ data: result.value, error: null }, 200);
	},
);

export const deleteWorkoutRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'delete',
		path: '/workouts/{id}',
		request: { params: WorkoutIdParamSchema },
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
				description: 'Workout Deleted',
			},
			404: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Workout Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.WORKOUTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const existing = await c.var.tenantDb
			.select({ id: workouts.id })
			.from(workouts)
			.where(eq(workouts.id, id))
			.get();

		if (!existing) {
			return c.json({ data: null, error: { message: 'Workout not found' } }, 404);
		}

		// Delete sections first (cascades exercises), then workout
		await c.var.tenantDb
			.delete(workoutSections)
			.where(eq(workoutSections.workoutId, id))
			.run();
		await c.var.tenantDb.delete(workouts).where(eq(workouts.id, id)).run();

		return c.json({ data: null, error: null }, 200);
	},
);

export const duplicateWorkoutRoute = new OpenAPIHono<Context>({
	defaultHook,
}).openapi(
	createRoute({
		method: 'post',
		path: '/workouts/{id}/duplicate',
		request: { params: WorkoutIdParamSchema },
		responses: {
			201: {
				content: {
					'application/json': {
						schema: z.object({ data: z.any(), error: z.null() }),
					},
				},
				description: 'Workout Duplicated',
			},
			404: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Workout Not Found',
			},
			500: {
				content: {
					'application/json': { schema: ErrorResponseSchema },
				},
				description: 'Internal Server Error',
			},
		},
		tags: [RouteTag.WORKOUTS],
	}),
	async (c) => {
		const { id } = c.req.valid('param');

		const original = await c.var.tenantDb
			.select()
			.from(workouts)
			.where(eq(workouts.id, id))
			.get();

		if (!original) {
			return c.json({ data: null, error: { message: 'Workout not found' } }, 404);
		}

		const newId = generateId('workout');
		const now = new Date();

		// Duplicate workout as template
		const { createdAt: _, id: _origId, updatedAt: _u, ...rest } = original;
		await c.var.tenantDb
			.insert(workouts)
			.values({
				...rest,
				createdAt: now,
				id: newId,
				isTemplate: true,
				name: `${original.name} (Copy)`,
				updatedAt: now,
			})
			.run();

		// Duplicate sections and exercises
		const originalSections = await c.var.tenantDb
			.select()
			.from(workoutSections)
			.where(eq(workoutSections.workoutId, id))
			.all();

		for (const section of originalSections) {
			const newSectionId = generateId('section');
			const { id: _sId, workoutId: _wId, ...sectionRest } = section;

			await c.var.tenantDb
				.insert(workoutSections)
				.values({
					...sectionRest,
					id: newSectionId,
					workoutId: newId,
				})
				.run();

			const originalExercises = await c.var.tenantDb
				.select()
				.from(workoutExercises)
				.where(eq(workoutExercises.sectionId, section.id))
				.all();

			for (const exercise of originalExercises) {
				const { id: _eId, sectionId: _eSId, ...exerciseRest } = exercise;
				await c.var.tenantDb
					.insert(workoutExercises)
					.values({
						...exerciseRest,
						id: generateId('workoutExercise'),
						sectionId: newSectionId,
					})
					.run();
			}
		}

		const created = await c.var.tenantDb
			.select()
			.from(workouts)
			.where(eq(workouts.id, newId))
			.get();

		return c.json({ data: created, error: null }, 201);
	},
);
