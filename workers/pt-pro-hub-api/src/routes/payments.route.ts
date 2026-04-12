import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import {
	CreateInvoiceSchema,
	CreatePaymentPlanSchema,
	PaymentPlanIdParamSchema,
	UpdateInvoiceSchema,
	UpdatePaymentPlanSchema,
} from '@pt-pro-hub/validators/payment';
import { Result } from 'better-result';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { invoices, paymentPlans } from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

export const paymentsRoute = new OpenAPIHono<Context>({ defaultHook })
	// ── Payment plans ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/payments/plans',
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
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const rows = await c.var.tenantDb.select().from(paymentPlans).all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/payments/plans',
			request: {
				body: {
					content: { 'application/json': { schema: CreatePaymentPlanSchema } },
				},
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Payment Plan Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const body = c.req.valid('json');
			const now = new Date();

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(paymentPlans)
					.values({
						...body,
						createdAt: now,
						id: generateId('paymentPlan'),
						sessionsRemaining: body.sessionsIncluded,
						updatedAt: now,
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to create payment plan' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	.openapi(
		createRoute({
			method: 'patch',
			path: '/payments/plans/{id}',
			request: {
				body: {
					content: { 'application/json': { schema: UpdatePaymentPlanSchema } },
				},
				params: PaymentPlanIdParamSchema,
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Payment Plan Updated',
				},
				404: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Payment Plan Not Found',
				},
			},
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const { id } = c.req.valid('param');
			const body = c.req.valid('json');

			const result = await c.var.tenantDb
				.update(paymentPlans)
				.set({ ...body, updatedAt: new Date() })
				.where(eq(paymentPlans.id, id))
				.returning()
				.get();

			if (!result) {
				return c.json(
					{ data: null, error: { message: 'Payment plan not found' } },
					404,
				);
			}

			return c.json({ data: result, error: null }, 200);
		},
	)

	// ── Invoices ──

	.openapi(
		createRoute({
			method: 'get',
			path: '/payments/invoices',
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
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const rows = await c.var.tenantDb.select().from(invoices).all();
			return c.json({ data: rows, error: null }, 200);
		},
	)

	.openapi(
		createRoute({
			method: 'post',
			path: '/payments/invoices',
			request: {
				body: {
					content: { 'application/json': { schema: CreateInvoiceSchema } },
				},
			},
			responses: {
				201: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Invoice Created',
				},
				500: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Internal Server Error',
				},
			},
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const body = c.req.valid('json');
			const now = new Date();

			const result = await Result.tryPromise(() =>
				c.var.tenantDb
					.insert(invoices)
					.values({
						...body,
						createdAt: now,
						id: generateId('invoice'),
						updatedAt: now,
					})
					.returning()
					.get(),
			);

			if (result.isErr()) {
				console.error(result.error);
				return c.json(
					{ data: null, error: { message: 'Failed to create invoice' } },
					500,
				);
			}

			return c.json({ data: result.value, error: null }, 201);
		},
	)

	.openapi(
		createRoute({
			method: 'patch',
			path: '/payments/invoices/{id}',
			request: {
				body: {
					content: { 'application/json': { schema: UpdateInvoiceSchema } },
				},
				params: z.object({ id: z.string().min(1) }),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({ data: z.any(), error: z.null() }),
						},
					},
					description: 'Invoice Updated',
				},
				404: {
					content: { 'application/json': { schema: ErrorResponseSchema } },
					description: 'Invoice Not Found',
				},
			},
			tags: [RouteTag.PAYMENTS],
		}),
		async (c) => {
			const { id } = c.req.valid('param');
			const body = c.req.valid('json');

			const updateData: Record<string, unknown> = {
				...body,
				updatedAt: new Date(),
			};

			// Auto-set paidAt when marking as paid
			if (body.status === 'paid') {
				updateData.paidAt = new Date();
			}

			const result = await c.var.tenantDb
				.update(invoices)
				.set(updateData)
				.where(eq(invoices.id, id))
				.returning()
				.get();

			if (!result) {
				return c.json(
					{ data: null, error: { message: 'Invoice not found' } },
					404,
				);
			}

			return c.json({ data: result, error: null }, 200);
		},
	);
