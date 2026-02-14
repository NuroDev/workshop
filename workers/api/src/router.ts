import { OpenAPIHono } from '@hono/zod-openapi';
import { apiReference } from '@scalar/hono-api-reference';
import { z } from 'zod';

import { healthRoute } from '~/routes/health.route';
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

	.doc('/spec.json', (c) => ({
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
		apiReference<Context>({
			pageTitle: 'API | VLR.gg',
			spec: {
				title: 'API | VLR.gg',
				url: '/spec.json',
			},
			theme: 'saturn',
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
