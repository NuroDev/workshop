import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { db } from '~/db';
import { attempts } from '~/db/schema';
import { AttemptSelectSchema } from '~/db/zod';
import { accessAuth } from '~/middleware/access';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

const middleware = [accessAuth()];

const listAttemptsRoute = createRoute({
	description: 'List recent attempts, optionally filtered by product id',
	method: 'get',
	middleware,
	path: '/api/attempts',
	request: {
		query: z.object({
			limit: z.coerce.number().int().min(1).max(200).default(50),
			productId: z.string().optional(),
		}),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: z.object({
						data: z.array(AttemptSelectSchema),
						error: z.null(),
					}),
				},
			},
			description: 'OK',
		},
	},
	tags: [RouteTag.ATTEMPTS],
});

export const attemptsRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	listAttemptsRoute,
	async (c) => {
		const { limit, productId } = c.req.valid('query');

		const baseQuery = db.select().from(attempts);
		const rows = await (productId
			? baseQuery
					.where(eq(attempts.productId, productId))
					.orderBy(desc(attempts.startedAt))
					.limit(limit)
			: baseQuery.orderBy(desc(attempts.startedAt)).limit(limit));

		return c.json({ data: rows, error: null }, 200);
	},
);
