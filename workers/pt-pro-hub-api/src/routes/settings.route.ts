import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { UpdateSettingsSchema } from '@pt-pro-hub/validators/settings';
import { Result } from 'better-result';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { tenantSettings } from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const settingsRoute = new OpenAPIHono<Context>({ defaultHook })
	// GET /settings
	.openapi(
		createRoute({
			method: 'get',
			path: '/settings',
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
				500: {
					content: {
						'application/json': {
							schema: ErrorResponseSchema,
						},
					},
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.SETTINGS],
		}),
		async (c) => {
			const result = await Result.tryPromise(() =>
				c.var.tenantDb.select().from(tenantSettings).get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: { message: 'Failed to fetch settings' },
					},
					500,
				);
			}

			// If no settings exist, create defaults
			if (!result.value) {
				const id = generateId('settings');
				const now = new Date();
				const defaults = await c.var.tenantDb
					.insert(tenantSettings)
					.values({
						brandName: c.var.tenant.name,
						createdAt: now,
						id,
						updatedAt: now,
					})
					.returning()
					.get();

				return c.json({ data: defaults, error: null }, 200);
			}

			return c.json({ data: result.value, error: null }, 200);
		},
	)

	// PATCH /settings
	.openapi(
		createRoute({
			method: 'patch',
			path: '/settings',
			request: {
				body: {
					content: {
						'application/json': {
							schema: UpdateSettingsSchema,
						},
					},
				},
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
					description: 'Settings Updated',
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
			tags: [RouteTag.SETTINGS],
		}),
		async (c) => {
			const body = c.req.valid('json');

			// Get existing settings (or create if none)
			const existing = await c.var.tenantDb
				.select({ id: tenantSettings.id })
				.from(tenantSettings)
				.get();

			if (!existing) {
				const id = generateId('settings');
				const now = new Date();
				const created = await c.var.tenantDb
					.insert(tenantSettings)
					.values({
						...body,
						brandName: body.brandName ?? c.var.tenant.name,
						createdAt: now,
						id,
						updatedAt: now,
					})
					.returning()
					.get();

				return c.json({ data: created, error: null }, 200);
			}

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.update(tenantSettings)
					.set({ ...body, updatedAt: new Date() })
					.where(eq(tenantSettings.id, existing.id))
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: { message: 'Failed to update settings' },
					},
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 200);
		},
	);
