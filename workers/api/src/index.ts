import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { BASE_VLR_URL } from './constants';
import {
	EventsPageSchema,
	EventsStatusEnum,
	MatchTypeEnum,
	RankingsRegionEnum,
	StatsRegionEnum,
	StatsTimespanSchema,
} from './schemas';

const v1 = new OpenAPIHono()
	.openapi(
		createRoute({
			method: 'get',
			path: '/events',
			request: {
				query: z.object({
					page: EventsPageSchema.openapi('', {
						title: 'Page',
						description:
							'Page number for pagination (only applies to completed events)',
					}),
					status: EventsStatusEnum.openapi('', {
						title: 'Event Status',
						description: 'Filter events by their status',
					}),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({}),
						},
					},
					description: 'List events',
				},
			},
		}),
		(c) => c.json({}),
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/match/:type',
			request: {
				// TODO(@nurodev): Add query params for `limit`, `from`, `to`, `timeout`, etc.
				params: z.object({
					type: MatchTypeEnum.openapi('', {
						title: 'Match Type',
						description: 'Type of match to retrieve',
					}),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({}),
						},
					},
					description: 'Get match details',
				},
			},
		}),
		(c) => c.json({}),
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/news',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({}),
						},
					},
					description: 'List news articles',
				},
			},
		}),
		(c) => c.json({}),
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/rankings/:region',
			request: {
				params: z.object({
					region: RankingsRegionEnum.openapi('Region', {
						title: 'Region',
						description: 'The shortname of the region to get rankings for',
					}),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({}),
						},
					},
					description: 'Get player rankings',
				},
			},
		}),
		(c) => c.json({}),
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/stats/:region',
			request: {
				params: z.object({
					region: StatsRegionEnum.openapi('Region', {
						title: 'Region',
						description: 'The shortname of the region to get statistics for',
					}),
				}),
				query: z.object({
					timespan: StatsTimespanSchema.openapi('', {
						title: 'Timespan',
						description:
							'The timespan to retrieve statistics for (in days, or "all" for all time)',
					}),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({}),
						},
					},
					description: 'Get player statistics',
				},
			},
		}),
		(c) => c.json({}),
	);

const app = new OpenAPIHono()
	.openapi(
		createRoute({
			method: 'get',
			path: '/health',
			responses: {
				200: {
					content: {
						'text/plain': {
							schema: z.literal('OK'),
						},
					},
					description: 'Successful Response',
				},
				503: {
					content: {
						'text/plain': {
							schema: z.string(),
						},
					},
					description: 'Service Unavailable',
				},
			},
		}),
		async (c) => {
			const response = await fetch(BASE_VLR_URL);
			if (!response.ok) return c.text('VLR.gg is unreachable', 503);
			return c.text('OK');
		},
	)

	.route('/v1', v1)

	.doc('/spec.json', (c) => ({
		// TODO(@nurodev): Add documentation info / servers
		info: {
			version: '1.0.0',
			title: 'My API',
		},
		openapi: '3.0.0',
		servers: [
			{
				url: new URL(c.req.url).origin,
			},
		],
		security: [],
	}))

	.get(
		'/',
		Scalar<{ Bindings: Env }>((c) => ({
			showToolbar: c.env.ENVIRONMENT === 'production' ? 'never' : undefined,
			theme: 'saturn',
			url: '/spec.json',
		})),
	);

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
