import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { RouteTag } from '~/constants';

import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';

const ResponseSchema = z.object({
	data: z.null(),
	error: z.null(),
});

export const healthRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		description: 'Get the healthiness of the service',
		method: 'get',
		path: '/health',
		responses: {
			200: {
				content: {
					'application/json': {
						schema: ResponseSchema,
					},
				},
				description: 'Successful Response',
			},
		},
		tags: [RouteTag.SERVICE],
	}),
	(c) =>
		c.json(
			{
				data: null,
				error: null,
			},
			200,
		),
);
