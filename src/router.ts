import { OpenAPIHono } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';

import { healthRoute } from '~/routes/health.route';
import {
	getMatchRoute,
	listMatchesRoute,
	trackMatchesRoute,
} from '~/routes/matches.route';
import {
	listTrackersRoute,
	registryRoute,
	startTrackerRoute,
	stopTrackerRoute,
} from '~/routes/trackers.route';
import type { Context, ErrorResponse } from '~/types';
import { defaultHook } from '~/utils/hono';

export const app = new OpenAPIHono<Context>({ defaultHook })

	// Service
	.route('/', healthRoute)

	// Matches
	.route('/', listMatchesRoute)
	.route('/', getMatchRoute)
	.route('/', trackMatchesRoute)

	// Trackers
	.route('/', listTrackersRoute)
	.route('/', registryRoute)
	.route('/', startTrackerRoute)
	.route('/', stopTrackerRoute)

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
