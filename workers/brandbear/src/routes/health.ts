import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';

export const healthRoutes = new OpenAPIHono<{ Bindings: Env }>()
	.openapi(
		createRoute({
			method: 'get',
			path: '/healthz',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								ok: z.literal(true),
							}),
						},
					},
					description: 'Liveness',
				},
			},
		}),
		(c) =>
			c.json(
				{
					ok: true as const,
				},
				200,
			),
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/version',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								id: z.string().nullable(),
								tag: z.string().nullable(),
								timestamp: z.string().nullable(),
							}),
						},
					},
					description: 'Worker version metadata',
				},
			},
		}),
		(c) => {
			const meta = c.env.METADATA;
			return c.json(
				{
					id: meta.id ?? null,
					tag: meta.tag ?? null,
					timestamp: meta.timestamp ?? null,
				},
				200,
			);
		},
	);
