import { OpenAPIHono } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { z } from 'zod';

import { healthRoute } from '~/routes/health.route';
import { listMatchesRoute } from '~/routes/matches.route';
import type { Context, ErrorResponse } from '~/types';

export const app = new OpenAPIHono<Context>({
	defaultHook: (result, c) => {
		if (!result.success)
			return c.json<ErrorResponse>(
				{
					data: null,
					error: {
						message: z.prettifyError(result.error),
					},
				},
				400,
			);
	},
})

	.route('/', healthRoute)
	.route('/', listMatchesRoute)

	.doc('/spec', (c) => ({
		info: {
			description: 'Unofficial VLR.gg API',
			title: 'API | VLR.gg',
			version: '1.0.0',
		},
		openapi: '3.1.0',
		servers: [
			{
				url: new URL(c.req.url).origin,
			},
		],
		security: [],
	}))

	.get(
		'/',
		Scalar<Context>({
			agent: {
				disabled: true,
			},
			pageTitle: 'API | VLR.gg',
			theme: 'saturn',
			title: 'API | VLR.gg',
			url: '/spec',
		}),
	)

	.notFound((c) =>
		c.json<ErrorResponse>(
			{
				data: null,
				error: { message: 'Not Found' },
			},
			404,
		),
	);
