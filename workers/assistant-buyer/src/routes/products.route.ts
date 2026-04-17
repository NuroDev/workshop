import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import {
	MAX_INTERVAL_SECONDS,
	MIN_INTERVAL_SECONDS,
	ProductMode,
	ProductPriority,
	ProductState,
	RouteTag,
	SiteSlug,
} from '~/constants';
import { db } from '~/db';
import { products } from '~/db/schema';
import { ProductSelectSchema } from '~/db/zod';
import { accessAuth } from '~/middleware/access';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

const middleware = [accessAuth()];

const ProductResponseSchema = ProductSelectSchema;

const asValues = <T extends Record<string, string>>(obj: T) =>
	Object.values(obj) as [T[keyof T], ...Array<T[keyof T]>];

const CreateProductSchema = z.object({
	active: z.boolean().default(true),
	intervalSeconds: z
		.number()
		.int()
		.min(MIN_INTERVAL_SECONDS)
		.max(MAX_INTERVAL_SECONDS)
		.optional(),
	mode: z.enum(asValues(ProductMode)).default(ProductMode.NOTIFY),
	priority: z.enum(asValues(ProductPriority)).default(ProductPriority.SLOW),
	profileId: z.string().nullable().optional(),
	site: z.enum(asValues(SiteSlug)),
	targetPriceCents: z.number().int().nonnegative().nullable().optional(),
	title: z.string().nullable().optional(),
	url: z.url(),
});

const UpdateProductSchema = CreateProductSchema.partial();

const listProductsRoute = createRoute({
	description: 'List all tracked products',
	method: 'get',
	middleware,
	path: '/api/products',
	responses: {
		200: {
			content: {
				'application/json': {
					schema: z.object({
						data: z.array(ProductResponseSchema),
						error: z.null(),
					}),
				},
			},
			description: 'OK',
		},
	},
	tags: [RouteTag.PRODUCTS],
});

const createProductRoute = createRoute({
	description: 'Register a new tracked product',
	method: 'post',
	middleware,
	path: '/api/products',
	request: {
		body: {
			content: {
				'application/json': {
					schema: CreateProductSchema,
				},
			},
		},
	},
	responses: {
		201: {
			content: {
				'application/json': {
					schema: z.object({ data: ProductResponseSchema, error: z.null() }),
				},
			},
			description: 'Created',
		},
	},
	tags: [RouteTag.PRODUCTS],
});

const updateProductRoute = createRoute({
	description: 'Update an existing tracked product',
	method: 'patch',
	middleware,
	path: '/api/products/{id}',
	request: {
		body: {
			content: {
				'application/json': {
					schema: UpdateProductSchema,
				},
			},
		},
		params: z.object({ id: z.string() }),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: z.object({ data: ProductResponseSchema, error: z.null() }),
				},
			},
			description: 'OK',
		},
		404: {
			content: {
				'application/json': {
					schema: z.object({
						data: z.null(),
						error: z.object({ message: z.string() }),
					}),
				},
			},
			description: 'Not Found',
		},
	},
	tags: [RouteTag.PRODUCTS],
});

const deleteProductRoute = createRoute({
	description: 'Delete a tracked product',
	method: 'delete',
	middleware,
	path: '/api/products/{id}',
	request: {
		params: z.object({ id: z.string() }),
	},
	responses: {
		204: { description: 'No Content' },
	},
	tags: [RouteTag.PRODUCTS],
});

const DEFAULT_HOT_INTERVAL = 10;
const DEFAULT_SLOW_INTERVAL = 60;

export const productsRoute = new OpenAPIHono<Context>({ defaultHook })
	.openapi(listProductsRoute, async (c) => {
		const rows = await db.select().from(products);
		return c.json({ data: rows, error: null }, 200);
	})
	.openapi(createProductRoute, async (c) => {
		const body = c.req.valid('json');
		const interval =
			body.intervalSeconds ??
			(body.priority === ProductPriority.HOT
				? DEFAULT_HOT_INTERVAL
				: DEFAULT_SLOW_INTERVAL);

		const [row] = await db
			.insert(products)
			.values({
				active: body.active,
				id: generateId(),
				intervalSeconds: interval,
				lastState: ProductState.UNKNOWN,
				mode: body.mode,
				priority: body.priority,
				profileId: body.profileId ?? null,
				site: body.site,
				targetPriceCents: body.targetPriceCents ?? null,
				title: body.title ?? null,
				url: body.url,
			})
			.returning();

		return c.json({ data: row!, error: null }, 201);
	})
	.openapi(updateProductRoute, async (c) => {
		const { id } = c.req.valid('param');
		const body = c.req.valid('json');

		const [row] = await db
			.update(products)
			.set({
				...body,
				updatedAt: Date.now(),
			})
			.where(eq(products.id, id))
			.returning();

		if (!row)
			return c.json({ data: null, error: { message: 'Product not found' } }, 404);
		return c.json({ data: row, error: null }, 200);
	})
	.openapi(deleteProductRoute, async (c) => {
		const { id } = c.req.valid('param');
		await db.delete(products).where(eq(products.id, id));
		return c.body(null, 204);
	});
