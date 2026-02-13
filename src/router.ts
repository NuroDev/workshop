import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { apiReference } from '@scalar/hono-api-reference';
import { z } from 'zod';

import { eventsRouter } from '~/routes/events';
import { matchesRouter } from '~/routes/matches';
import { newsRouter } from '~/routes/news';
import { playersRouter } from '~/routes/players';
import { teamsRouter } from '~/routes/teams';
import type { AppBindings } from '~/types';

export const app = new OpenAPIHono<AppBindings>({
	defaultHook: (result, c) => {
		if (!result.success)
			return c.json(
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

	// GET /health
	.openapi(
		createRoute({
			method: 'get',
			path: '/health',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.null(),
							}),
						},
					},
					description: 'Successful Response',
				},
			},
			tags: ['Health'],
		}),
		(c) =>
			c.json(
				{
					data: null,
					error: null,
				},
				200,
			),
	)

	// API routes
	.route('/v1/events', eventsRouter)
	.route('/v1/matches', matchesRouter)
	.route('/v1/news', newsRouter)
	.route('/v1/players', playersRouter)
	.route('/v1/teams', teamsRouter)

	// OpenAPI documentation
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

	// Scalar API reference UI at root
	.get(
		'/',
		apiReference<{ Bindings: Env }>({
			pageTitle: 'API | VLR.gg',
			spec: {
				title: 'API | VLR.gg',
				url: '/spec.json',
			},
			theme: 'saturn',
		}),
	);
