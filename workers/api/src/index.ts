import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { load as parseHtml } from 'cheerio';

import { BASE_VLR_URL } from './constants';
import {
	EventsPageSchema,
	RankingsRegionEnum,
	StatsRegionEnum,
	StatsTimespanSchema,
} from './schemas';

const app = new OpenAPIHono({
	defaultHook: (result, c) => {
		if (!result.success) {
			const isInvalidRegionParam = result.error.issues.some(({ path }) =>
				path.includes('region'),
			);
			if (isInvalidRegionParam) return c.notFound();

			return c.json({
				data: null,
				error: {
					message: z.prettifyError(result.error),
				},
			});
		}
	},
})

	// GET /events/:status
	.openapi(
		createRoute({
			method: 'get',
			path: '/events/completed',
			request: {
				query: z.object({
					page: EventsPageSchema.openapi('', {
						title: 'Page',
						description: 'Page number for pagination',
					}),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'List completed events',
				},
			},
		}),
		async (c) => {
			const eventsUrl = new URL('/events', BASE_VLR_URL);
			const response = await fetch(eventsUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/events/upcoming',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'List upcoming events',
				},
			},
		}),
		async (c) => {
			const eventsUrl = new URL('/events', BASE_VLR_URL);
			const response = await fetch(eventsUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)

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
				503: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.object({
									message: z.string(),
								}),
							}),
						},
					},
					description: 'Service Unavailable',
				},
			},
		}),
		async (c) => {
			const healthUrl = new URL('/', BASE_VLR_URL);
			const response = await fetch(healthUrl);
			if (!response.ok)
				return c.json(
					{
						data: null,
						error: {
							message: 'VLR.gg is unreachable',
						},
					},
					503,
				);

			return c.json(
				{
					data: null,
					error: null,
				},
				200,
			);
		},
	)

	// GET /matches/:type
	.openapi(
		createRoute({
			method: 'get',
			path: '/matches/live_score',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'List live match scores',
				},
			},
		}),
		async (c) => {
			const matchesUrl = new URL('/matches', BASE_VLR_URL);
			const response = await fetch(matchesUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/matches/results',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'List match results',
				},
			},
		}),
		async (c) => {
			const matchesUrl = new URL('/matches', BASE_VLR_URL);
			const response = await fetch(matchesUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)
	.openapi(
		createRoute({
			method: 'get',
			path: '/matches/upcoming',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'List upcoming matches',
				},
			},
		}),
		async (c) => {
			const matchesUrl = new URL('/matches', BASE_VLR_URL);
			const response = await fetch(matchesUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)

	// GET /news
	.openapi(
		createRoute({
			method: 'get',
			path: '/news',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'List news articles',
				},
			},
		}),
		async (c) => {
			const newsUrl = new URL('/news', BASE_VLR_URL);
			const response = await fetch(newsUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)

	// GET /rankings/:region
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
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'Get player rankings',
				},
			},
		}),
		async (c) => {
			const { region } = c.req.valid('param');
			const rankingsUrl = new URL(`/rankings/${region}`, BASE_VLR_URL);
			const response = await fetch(rankingsUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)

	// GET /stats/:region?timespan=30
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
							schema: z.object({
								data: z.array(z.object({})),
								error: z.null(),
							}),
						},
					},
					description: 'Get player statistics',
				},
			},
		}),
		async (c) => {
			const { region } = c.req.valid('param');
			const rankingsUrl = new URL('/stats', BASE_VLR_URL);
			rankingsUrl.searchParams.set('event_group_id', 'all');
			rankingsUrl.searchParams.set('event_id', 'all');
			rankingsUrl.searchParams.set('region', region);
			rankingsUrl.searchParams.set('country', 'all');
			rankingsUrl.searchParams.set('min_rounds', '200');
			rankingsUrl.searchParams.set('min_rating', '1550');
			rankingsUrl.searchParams.set('agent', 'all');
			rankingsUrl.searchParams.set('map_id', 'all');

			const response = await fetch(rankingsUrl);
			const html = await response.text();
			const _$ = parseHtml(html);

			return c.json({
				data: [],
				error: null,
			});
		},
	)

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
