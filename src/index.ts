import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';

import { BASE_VLR_URL } from '~/constants';
import {
	getCompletedEvents,
	getLiveScores,
	getMatchResults,
	getNewsArticles,
	getRankings,
	getStats,
	getUpcomingEvents,
	getUpcomingMatches,
} from '~/parser';
import {
	EventSchema,
	EventsPageSchema,
	LiveMatchSchema,
	MatchSchema,
	NewsSchema,
	RankingSchema,
	RankingsRegionEnum,
	StatSchema,
	StatsRegionEnum,
	StatsTimespanSchema,
} from '~/schemas';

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
			const events = await getCompletedEvents();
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
			const events = await getUpcomingEvents();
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
								data: z.array(LiveMatchSchema),
								error: z.null(),
							}),
						},
					},
					description: 'List live match scores',
				},
			},
		}),
		async (c) => {
			const matches = await getLiveScores();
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
			const matches = await getMatchResults();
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
			const matches = await getUpcomingMatches();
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
			const articles = await getNewsArticles();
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

			const rankings = await getRankings(region);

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

			const stats = await getStats(region, timespan);

			return c.json({
				data: stats,
				error: null,
			});
		},
	)

	.doc('/spec.json', (c) => ({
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
