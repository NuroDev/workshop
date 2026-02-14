import { OpenAPIHono } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';

import { getEventRoute, listEventsRoute } from '~/routes/events.route';
import { healthRoute } from '~/routes/health.route';
import { getMatchRoute, listMatchesRoute } from '~/routes/matches.route';
import { getNewsRoute, listNewsRoute } from '~/routes/news.route';
import type { Context, ErrorResponse } from '~/types';
import { defaultHook } from '~/utils/hono';

export const app = new OpenAPIHono<Context>({ defaultHook })

	// Service
	.route('/', healthRoute)

	// Events
	.route('/', listEventsRoute)
	.route('/', getEventRoute)

	// Matches
	.route('/', listMatchesRoute)
	.route('/', getMatchRoute)

	// News
	.route('/', listNewsRoute)
	.route('/', getNewsRoute)

	// OpenAPI
	.doc('/spec.json', (c) => ({
		info: {
			// contact: {
			// 	email: '#',
			// 	name: 'Contact',
			// 	url: '#',
			// },
			// description: 'TODO',
			// license: {
			// 	name: 'License',
			// 	url: '#',
			// },
			// termsOfService: '#',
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
			showDeveloperTools: 'never',
			theme: 'saturn',
			title: 'API | VLR.gg',
			url: '/spec.json',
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
