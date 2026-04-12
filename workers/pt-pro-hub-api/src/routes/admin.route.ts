import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { Result } from 'better-result';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { tenants } from '~/db/control-plane-schema';
import { adminAuth } from '~/middleware/admin-auth.middleware';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

const CreateTenantSchema = z.object({
	name: z.string().min(1).max(255),
	ownerEmail: z.string().email(),
	slug: z
		.string()
		.min(3)
		.max(63)
		.regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
});

const UpdateTenantSchema = z.object({
	name: z.string().min(1).max(255).optional(),
	plan: z.enum(['trial', 'starter', 'pro', 'enterprise']).optional(),
	status: z.enum(['provisioning', 'active', 'suspended', 'deleted']).optional(),
});

export const adminRoute = new OpenAPIHono<Context>({ defaultHook })
	.use(adminAuth())

	// POST /admin/tenants — provision a new tenant
	.openapi(
		createRoute({
			method: 'post',
			path: '/tenants',
			request: {
				body: {
					content: {
						'application/json': {
							schema: CreateTenantSchema,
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
					description: 'Tenant Created',
				},
				409: {
					content: {
						'application/json': {
							schema: ErrorResponseSchema,
						},
					},
					description: 'Slug Already Taken',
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
			tags: [RouteTag.ADMIN],
		}),
		async (c) => {
			const { name, ownerEmail, slug } = c.req.valid('json');
			const db = c.var.controlPlaneDb;

			// Check slug uniqueness
			const existing = await db
				.select({ id: tenants.id })
				.from(tenants)
				.where(eq(tenants.slug, slug))
				.get();

			if (existing) {
				return c.json(
					{
						data: null,
						error: { message: 'Slug already taken' },
					},
					409,
				);
			}

			const id = generateId('tenant');
			const now = new Date();
			const trialEndsAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

			// TODO: Call CF API to create D1 database and R2 bucket
			// For now, use placeholder values
			const d1DatabaseId = `d1-${slug}`;
			const d1DatabaseName = `pt-pro-hub-${slug}`;
			const r2BucketName = `pt-pro-hub-${slug}`;

			const result = await Result.tryPromise(() =>
				db
					.insert(tenants)
					.values({
						createdAt: now,
						d1DatabaseId,
						d1DatabaseName,
						id,
						name,
						ownerEmail,
						plan: 'trial',
						r2BucketName,
						slug,
						status: 'active',
						trialEndsAt,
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
						error: { message: 'Failed to create tenant' },
					},
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	// GET /admin/tenants — list all tenants
	.openapi(
		createRoute({
			method: 'get',
			path: '/tenants',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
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
							schema: ErrorResponseSchema,
						},
					},
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.ADMIN],
		}),
		async (c) => {
			const result = await Result.tryPromise(() =>
				c.var.controlPlaneDb.select().from(tenants).all(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: { message: 'Failed to fetch tenants' },
					},
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 200);
		},
	)

	// PATCH /admin/tenants/:id — update tenant
	.openapi(
		createRoute({
			method: 'patch',
			path: '/tenants/{id}',
			request: {
				body: {
					content: {
						'application/json': {
							schema: UpdateTenantSchema,
						},
					},
				},
				params: z.object({
					id: z.string().min(1),
				}),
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
					description: 'Tenant Updated',
				},
				404: {
					content: {
						'application/json': {
							schema: ErrorResponseSchema,
						},
					},
					description: 'Tenant Not Found',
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
			tags: [RouteTag.ADMIN],
		}),
		async (c) => {
			const { id } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await Result.tryPromise(() =>
				c.var.controlPlaneDb
					.update(tenants)
					.set({ ...body, updatedAt: new Date() })
					.where(eq(tenants.id, id))
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{
						data: null,
						error: { message: 'Failed to update tenant' },
					},
					500,
				);
			}

			if (!result.value) {
				return c.json(
					{
						data: null,
						error: { message: 'Tenant not found' },
					},
					404,
				);
			}

			return c.json({ data: result.value, error: null }, 200);
		},
	);
