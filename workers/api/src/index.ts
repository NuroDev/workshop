import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import {
	parseCompletedEvents,
	parseLiveMatches,
	parseMatchResults,
	parseNews,
	parseRankings,
	parseStats,
	parseUpcomingEvents,
	parseUpcomingMatches,
} from '@valor/parser';
import {
	EventSchema,
	EventsPageSchema,
	MatchSchema,
	NewsSchema,
	RankingSchema,
	RankingsRegionEnum,
	StatSchema,
	StatsRegionEnum,
	StatsTimespanSchema,
} from '@valor/schema';

const BASE_VLR_URL = 'https://www.vlr.gg';

export const app = new OpenAPIHono({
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
					page: EventsPageSchema,
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(EventSchema),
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
			const events = parseCompletedEvents(html);

			return c.json({
				data: events,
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
								data: z.array(EventSchema),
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
			const events = parseUpcomingEvents(html);

			return c.json({
				data: events,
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
								data: z.array(MatchSchema),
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
			const matches = parseLiveMatches(html);

			return c.json({
				data: matches,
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
								data: z.array(MatchSchema),
								error: z.null(),
							}),
						},
					},
					description: 'List match results',
				},
			},
		}),
		async (c) => {
			const matchesUrl = new URL('/matches/results', BASE_VLR_URL);
			const response = await fetch(matchesUrl);
			const html = await response.text();
			const matches = parseMatchResults(html);

			return c.json({
				data: matches,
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
								data: z.array(MatchSchema),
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
			const matches = parseUpcomingMatches(html);

			return c.json({
				data: matches,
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
								data: z.array(NewsSchema),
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
			const articles = parseNews(html);

			return c.json({
				data: articles,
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
					region: RankingsRegionEnum,
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(RankingSchema),
								error: z.null(),
							}),
						},
					},
					description: 'Get team rankings',
				},
			},
		}),
		async (c) => {
			const { region } = c.req.valid('param');
			const rankingsUrl = new URL(`/rankings/${region}`, BASE_VLR_URL);
			const response = await fetch(rankingsUrl);
			const html = await response.text();
			const rankings = parseRankings(html);

			return c.json({
				data: rankings,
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
					region: StatsRegionEnum,
				}),
				query: z.object({
					timespan: StatsTimespanSchema,
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(StatSchema),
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
			const { timespan } = c.req.valid('query');
			const statsUrl = new URL('/stats', BASE_VLR_URL);
			statsUrl.searchParams.set('agent', 'all');
			statsUrl.searchParams.set('country', 'all');
			statsUrl.searchParams.set('event_group_id', 'all');
			statsUrl.searchParams.set('event_id', 'all');
			statsUrl.searchParams.set('map_id', 'all');
			statsUrl.searchParams.set('min_rating', '1550');
			statsUrl.searchParams.set('min_rounds', '200');
			statsUrl.searchParams.set('region', region);
			statsUrl.searchParams.set('timespan', timespan);

			const response = await fetch(statsUrl);
			const html = await response.text();
			const stats = parseStats(html);

			return c.json({
				data: stats,
				error: null,
			});
		},
	)

	.doc('/spec.json', (c) => ({
		// TODO(@nurodev): Add documentation info / servers
		info: {
			description: 'Unofficial VLR.gg API',
			title: 'VLR.gg API',
			version: '1.0.0',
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
			pageTitle: 'VLR.gg API',
			showToolbar: c.env.ENVIRONMENT === 'production' ? 'never' : undefined,
			theme: 'saturn',
			title: 'VLR.gg API',
			url: '/spec.json',
		})),
	);

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
