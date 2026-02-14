import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { RouteTag } from '~/constants';

import { SelectMatch } from '~/db/zod';
import { db } from '~/middleware/db';
import { rateLimit } from '~/middleware/rate-limit';
import type { Context, SuccessResponse } from '~/types';

export const listMatchesRoute = new OpenAPIHono<Context>().openapi(
	createRoute({
		method: 'get',
		middleware: [db(), rateLimit()],
		path: '/api/v1/matches',
		request: {
			query: z.object({}),
		},
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.array(SelectMatch),
							error: z.null(),
						}),
					},
				},
				description: 'Successful Response',
			},
		},
		tags: [RouteTag.MATCHES],
	}),
	async (c) => {
		const _query = c.req.valid('query');
		const _db = c.get('db');

		return c.json<SuccessResponse<Array<z.infer<typeof SelectMatch>>>>(
			{
				data: [],
				error: null,
			},
			200,
		);
	},
);
