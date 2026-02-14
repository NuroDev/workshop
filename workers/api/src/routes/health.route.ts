import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';

import type { Context, SuccessResponse } from '~/types';

const ResponseSchema = z.object({
	data: z.null(),
	error: z.null(),
});

export const healthRoute = new OpenAPIHono<Context>().openapi(
	createRoute({
		method: 'get',
		path: '/api/health',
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
		tags: ['System'],
	}),
	(c) =>
		// TODO: Work out why passing in `SuccessResponse<null>` as a type arg here breaks types
		c.json(
			{
				data: null,
				error: null,
			} satisfies SuccessResponse<null>,
			200,
		),
);
