import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { RouteTag } from '~/constants';
import { exercises } from '~/db/schema';
import { tenantSettings } from '~/db/schema';
import { uploadFile, validateImage, validateVideo } from '~/lib/storage';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const uploadsRoute = new OpenAPIHono<Context>({ defaultHook })
	// ── Exercise video upload ──
	.openapi(
		createRoute({
			method: 'post',
			path: '/exercises/{id}/video',
			request: {
				params: z.object({ id: z.string().min(1) }),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({
									key: z.string(),
									size: z.number(),
									url: z.string(),
								}),
								error: z.null(),
							}),
						},
					},
					description: 'Video Uploaded',
				},
				400: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Invalid File',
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
			tags: [RouteTag.UPLOADS],
		}),
		async (c) => {
			const { id } = c.req.valid('param');

			// Verify exercise exists
			const exercise = await c.var.tenantDb
				.select({ id: exercises.id })
				.from(exercises)
				.where(eq(exercises.id, id))
				.get();

			if (!exercise) {
				return c.json(
					{ data: null, error: { message: 'Exercise not found' } },
					404,
				);
			}

			const formData = await c.req.parseBody();
			const file = formData['file'];

			if (!(file instanceof File)) {
				return c.json(
					{
						data: null,
						error: {
							message:
								'No file provided. Send as multipart form data with key "file".',
						},
					},
					400,
				);
			}

			const validationError = validateVideo(file);
			if (validationError) {
				return c.json(
					{ data: null, error: { message: validationError } },
					400,
				);
			}

			const data = await file.arrayBuffer();
			const result = await uploadFile(c.env.R2_BUCKET, {
				category: 'exercises',
				data,
				entityId: id,
				filename: 'video',
				tenantId: c.var.tenant.id,
				type: file.type,
			});

			// Update exercise record with video URL
			await c.var.tenantDb
				.update(exercises)
				.set({
					updatedAt: new Date(),
					videoType: 'upload',
					videoUrl: result.url,
				})
				.where(eq(exercises.id, id))
				.run();

			return c.json({ data: result, error: null }, 200);
		},
	)

	// ── Exercise thumbnail upload ──
	.openapi(
		createRoute({
			method: 'post',
			path: '/exercises/{id}/thumbnail',
			request: {
				params: z.object({ id: z.string().min(1) }),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({
									key: z.string(),
									size: z.number(),
									url: z.string(),
								}),
								error: z.null(),
							}),
						},
					},
					description: 'Thumbnail Uploaded',
				},
				400: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Invalid File',
				},
				404: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Exercise Not Found',
				},
			},
			tags: [RouteTag.UPLOADS],
		}),
		async (c) => {
			const { id } = c.req.valid('param');

			const exercise = await c.var.tenantDb
				.select({ id: exercises.id })
				.from(exercises)
				.where(eq(exercises.id, id))
				.get();

			if (!exercise) {
				return c.json(
					{ data: null, error: { message: 'Exercise not found' } },
					404,
				);
			}

			const formData = await c.req.parseBody();
			const file = formData['file'];

			if (!(file instanceof File)) {
				return c.json(
					{
						data: null,
						error: { message: 'No file provided.' },
					},
					400,
				);
			}

			const validationError = validateImage(file);
			if (validationError) {
				return c.json(
					{ data: null, error: { message: validationError } },
					400,
				);
			}

			const data = await file.arrayBuffer();
			const result = await uploadFile(c.env.R2_BUCKET, {
				category: 'exercises',
				data,
				entityId: id,
				filename: 'thumbnail',
				tenantId: c.var.tenant.id,
				type: file.type,
			});

			await c.var.tenantDb
				.update(exercises)
				.set({
					thumbnailUrl: result.url,
					updatedAt: new Date(),
				})
				.where(eq(exercises.id, id))
				.run();

			return c.json({ data: result, error: null }, 200);
		},
	)

	// ── Progress photo upload ──
	.openapi(
		createRoute({
			method: 'post',
			path: '/progress/{clientId}/photos/upload',
			request: {
				params: z.object({ clientId: z.string().min(1) }),
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({
									key: z.string(),
									photoId: z.string(),
									size: z.number(),
									url: z.string(),
								}),
								error: z.null(),
							}),
						},
					},
					description: 'Photo Uploaded',
				},
				400: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Invalid File',
				},
			},
			tags: [RouteTag.UPLOADS],
		}),
		async (c) => {
			const { clientId } = c.req.valid('param');

			const formData = await c.req.parseBody();
			const file = formData['file'];
			const angle = formData['angle'] as string | undefined;

			if (!(file instanceof File)) {
				return c.json(
					{
						data: null,
						error: { message: 'No file provided.' },
					},
					400,
				);
			}

			const validationError = validateImage(file);
			if (validationError) {
				return c.json(
					{ data: null, error: { message: validationError } },
					400,
				);
			}

			const photoId = generateId('photo');
			const data = await file.arrayBuffer();
			const result = await uploadFile(c.env.R2_BUCKET, {
				category: 'clients',
				data,
				entityId: `${clientId}/progress`,
				filename: photoId,
				tenantId: c.var.tenant.id,
				type: file.type,
			});

			// Insert progress photo record
			const { progressPhotos } = await import('~/db/schema');
			await c.var.tenantDb
				.insert(progressPhotos)
				.values({
					angle: angle as
						| 'back'
						| 'front'
						| 'side_left'
						| 'side_right'
						| undefined,
					clientId,
					createdAt: new Date(),
					id: photoId,
					photoUrl: result.url,
					takenAt: new Date(),
				})
				.run();

			return c.json(
				{
					data: { ...result, photoId },
					error: null,
				},
				201,
			);
		},
	)

	// ── Tenant logo upload ──
	.openapi(
		createRoute({
			method: 'post',
			path: '/settings/logo',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.object({
									key: z.string(),
									size: z.number(),
									url: z.string(),
								}),
								error: z.null(),
							}),
						},
					},
					description: 'Logo Uploaded',
				},
				400: {
					content: {
						'application/json': { schema: ErrorResponseSchema },
					},
					description: 'Invalid File',
				},
			},
			tags: [RouteTag.UPLOADS],
		}),
		async (c) => {
			const formData = await c.req.parseBody();
			const file = formData['file'];

			if (!(file instanceof File)) {
				return c.json(
					{
						data: null,
						error: { message: 'No file provided.' },
					},
					400,
				);
			}

			const validationError = validateImage(file);
			if (validationError) {
				return c.json(
					{ data: null, error: { message: validationError } },
					400,
				);
			}

			const data = await file.arrayBuffer();
			const result = await uploadFile(c.env.R2_BUCKET, {
				category: 'settings',
				data,
				entityId: 'branding',
				filename: 'logo',
				tenantId: c.var.tenant.id,
				type: file.type,
			});

			// Update tenant settings with logo URL
			const existing = await c.var.tenantDb
				.select({ id: tenantSettings.id })
				.from(tenantSettings)
				.get();

			if (existing) {
				await c.var.tenantDb
					.update(tenantSettings)
					.set({ logoUrl: result.url, updatedAt: new Date() })
					.where(eq(tenantSettings.id, existing.id))
					.run();
			}

			return c.json({ data: result, error: null }, 200);
		},
	);
