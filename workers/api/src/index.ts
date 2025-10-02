import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { load as parseHtml } from 'cheerio';

import { BASE_VLR_URL } from './constants';
import {
	EventSchema,
	EventsPageSchema,
	MatchSchema,
	type MatchTeamSchema,
	NewsSchema,
	RankingSchema,
	RankingsRegionEnum,
	StatSchema,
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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const events: Array<z.infer<typeof EventSchema>> = [];
			const elements = $('div.wf-label.mod-large.mod-completed')
				.parent()
				.find('a.wf-card.event-item')
				.toArray();
			for (const element of elements) {
				const $el = $(element);

				const dates = $el
					.find('.event-item-desc-item.mod-dates')
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim();

				const prize = $el
					.find('.event-item-desc-item.mod-prize')
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim();

				const region =
					$el
						.find('.event-item-desc-item.mod-location i.flag')
						.attr('class')
						?.split(' ')[1]
						?.replace('mod-', '') || '';

				const status = $el.find('.event-item-desc-item-status').text().trim();

				const thumbSrc = $el.find('.event-item-thumb img').attr('src') || '';
				const thumbnailUrl = thumbSrc.startsWith('//')
					? `https:${thumbSrc}`
					: thumbSrc;

				const title = $el.find('.event-item-title').text().trim();

				const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

				events.push({
					dates,
					prize,
					region,
					status,
					thumbnailUrl,
					title,
					url,
				});
			}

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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const events: Array<z.infer<typeof EventSchema>> = [];
			const elements = $('div.wf-label.mod-large.mod-upcoming')
				.parent()
				.find('a.wf-card.event-item')
				.toArray();
			for (const element of elements) {
				const $el = $(element);

				const dates = $el
					.find('.event-item-desc-item.mod-dates')
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim();

				const prize = $el
					.find('.event-item-desc-item.mod-prize')
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim();

				const region =
					$el
						.find('.event-item-desc-item.mod-location i.flag')
						.attr('class')
						?.split(' ')[1]
						?.replace('mod-', '') || '';

				const status = $el.find('.event-item-desc-item-status').text().trim();

				const thumbSrc = $el.find('.event-item-thumb img').attr('src') || '';
				const thumbnailUrl = thumbSrc.startsWith('//')
					? `https:${thumbSrc}`
					: thumbSrc;

				const title = $el.find('.event-item-title').text().trim();

				const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

				events.push({
					dates,
					prize,
					region,
					status,
					thumbnailUrl,
					title,
					url,
				});
			}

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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const matches: Array<z.infer<typeof MatchSchema>> = [];
			const elements = $('a.wf-module-item.match-item')
				.filter((_, el) => {
					const status = $(el).find('.ml-status').text().trim();
					return status === 'Live';
				})
				.toArray();

			for (const element of elements) {
				const $el = $(element);

				const eta = $el.find('.ml-eta').text().trim();

				const event = $el
					.find('.match-item-event')
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim();

				const series = $el.find('.match-item-event-series').text().trim();

				const status = $el.find('.ml-status').text().trim();

				const team1 = {
					flag:
						$el
							.find('.match-item-vs-team')
							.eq(0)
							.find('.flag')
							.attr('class')
							?.split(' ')[1]
							?.replace('mod-', '') || '',
					name: $el
						.find('.match-item-vs-team')
						.eq(0)
						.find('.match-item-vs-team-name .text-of')
						.clone()
						.children()
						.remove()
						.end()
						.text()
						.trim(),
					score: $el
						.find('.match-item-vs-team')
						.eq(0)
						.find('.match-item-vs-team-score')
						.text()
						.trim(),
				} satisfies z.infer<typeof MatchTeamSchema>;

				const team2 = {
					flag:
						$el
							.find('.match-item-vs-team')
							.eq(1)
							.find('.flag')
							.attr('class')
							?.split(' ')[1]
							?.replace('mod-', '') || '',
					name: $el
						.find('.match-item-vs-team')
						.eq(1)
						.find('.match-item-vs-team-name .text-of')
						.clone()
						.children()
						.remove()
						.end()
						.text()
						.trim(),
					score: $el
						.find('.match-item-vs-team')
						.eq(1)
						.find('.match-item-vs-team-score')
						.text()
						.trim(),
				} satisfies z.infer<typeof MatchTeamSchema>;

				const thumbnailSrc = $el.find('.match-item-icon img').attr('src') || '';
				const thumbnailUrl = thumbnailSrc.startsWith('//')
					? `https:${thumbnailSrc}`
					: thumbnailSrc;

				const time = $el.find('.match-item-time').text().trim();

				const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

				matches.push({
					eta,
					event,
					series,
					status,
					teams: [team1, team2],
					thumbnailUrl,
					time,
					url,
				});
			}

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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const matches: Array<z.infer<typeof MatchSchema>> = [];
			const elements = $('a.wf-module-item.match-item').toArray();

			for (const element of elements) {
				const $el = $(element);

				const eta = $el.find('.ml-eta').text().trim();

				const event = $el
					.find('.match-item-event')
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim();

				const series = $el.find('.match-item-event-series').text().trim();

				const status = $el.find('.ml-status').text().trim();

				const team1 = {
					flag:
						$el
							.find('.match-item-vs-team')
							.eq(0)
							.find('.flag')
							.attr('class')
							?.split(' ')[1]
							?.replace('mod-', '') || '',
					name: $el
						.find('.match-item-vs-team')
						.eq(0)
						.find('.match-item-vs-team-name .text-of')
						.clone()
						.children()
						.remove()
						.end()
						.text()
						.trim(),
					score: $el
						.find('.match-item-vs-team')
						.eq(0)
						.find('.match-item-vs-team-score')
						.text()
						.trim(),
				} satisfies z.infer<typeof MatchTeamSchema>;

				const team2 = {
					flag:
						$el
							.find('.match-item-vs-team')
							.eq(1)
							.find('.flag')
							.attr('class')
							?.split(' ')[1]
							?.replace('mod-', '') || '',
					name: $el
						.find('.match-item-vs-team')
						.eq(1)
						.find('.match-item-vs-team-name .text-of')
						.clone()
						.children()
						.remove()
						.end()
						.text()
						.trim(),
					score: $el
						.find('.match-item-vs-team')
						.eq(1)
						.find('.match-item-vs-team-score')
						.text()
						.trim(),
				} satisfies z.infer<typeof MatchTeamSchema>;

				const thumbnailSrc = $el.find('.match-item-icon img').attr('src') || '';
				const thumbnailUrl = thumbnailSrc.startsWith('//')
					? `https:${thumbnailSrc}`
					: thumbnailSrc;

				const time = $el.find('.match-item-time').text().trim();

				const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

				matches.push({
					eta,
					event,
					series,
					status,
					teams: [team1, team2],
					thumbnailUrl,
					time,
					url,
				});
			}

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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const matches: Array<z.infer<typeof MatchSchema>> = [];
			const elements = $('a.wf-module-item.match-item')
				.filter((_, el) => {
					const status = $(el).find('.ml-status').text().trim();
					return status === 'Upcoming';
				})
				.toArray();

			for (const element of elements) {
				const $el = $(element);

				const eta = $el.find('.ml-eta').text().trim();

				const event = $el
					.find('.match-item-event')
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim();

				const series = $el.find('.match-item-event-series').text().trim();

				const status = $el.find('.ml-status').text().trim();

				const team1 = {
					flag:
						$el
							.find('.match-item-vs-team')
							.eq(0)
							.find('.flag')
							.attr('class')
							?.split(' ')[1]
							?.replace('mod-', '') || '',
					name: $el
						.find('.match-item-vs-team')
						.eq(0)
						.find('.match-item-vs-team-name .text-of')
						.clone()
						.children()
						.remove()
						.end()
						.text()
						.trim(),
					score: $el
						.find('.match-item-vs-team')
						.eq(0)
						.find('.match-item-vs-team-score')
						.text()
						.trim(),
				} satisfies z.infer<typeof MatchTeamSchema>;

				const team2 = {
					flag:
						$el
							.find('.match-item-vs-team')
							.eq(1)
							.find('.flag')
							.attr('class')
							?.split(' ')[1]
							?.replace('mod-', '') || '',
					name: $el
						.find('.match-item-vs-team')
						.eq(1)
						.find('.match-item-vs-team-name .text-of')
						.clone()
						.children()
						.remove()
						.end()
						.text()
						.trim(),
					score: $el
						.find('.match-item-vs-team')
						.eq(1)
						.find('.match-item-vs-team-score')
						.text()
						.trim(),
				} satisfies z.infer<typeof MatchTeamSchema>;

				const thumbnailSrc = $el.find('.match-item-icon img').attr('src') || '';
				const thumbnailUrl = thumbnailSrc.startsWith('//')
					? `https:${thumbnailSrc}`
					: thumbnailSrc;

				const time = $el.find('.match-item-time').text().trim();

				const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

				matches.push({
					eta,
					event,
					series,
					status,
					teams: [team1, team2],
					thumbnailUrl,
					time,
					url,
				});
			}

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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const articles: Array<z.infer<typeof NewsSchema>> = [];
			const elements = $('a.wf-module-item').toArray();

			for (const element of elements) {
				const $el = $(element);

				const contentDiv = $el.find('div[style*="flex: 1"]');
				const metaText = contentDiv.find('.ge-text-light').text().trim();
				const metaParts = metaText.split('•').map((s) => s.trim());

				const author =
					metaParts.length > 2 ? metaParts[2].replace('by ', '').trim() : '';

				const date = metaParts.length > 1 ? metaParts[1].trim() : '';

				const description = contentDiv.find('div').eq(1).text().trim();

				const title = contentDiv.find('div').eq(0).text().trim();

				const url = new URL($el.attr('href') || '', BASE_VLR_URL).href;

				articles.push({
					author,
					date,
					description,
					title,
					url,
				});
			}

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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const rankings: Array<z.infer<typeof RankingSchema>> = [];
			const elements = $('tr.wf-card').toArray();

			for (const element of elements) {
				const $el = $(element);

				const country = $el.find('.rank-item-team-country').text().trim();

				const logoSrc = $el.find('.rank-item-team img').attr('src') || '';
				const logoUrl = logoSrc.startsWith('//') ? `https:${logoSrc}` : logoSrc;

				const rank = Number.parseInt(
					$el.find('.rank-item-rank a').text().trim(),
					10,
				);

				const rating = Number.parseInt(
					$el.find('.rank-item-rating a').text().trim(),
					10,
				);

				const team = $el
					.find('.rank-item-team div')
					.first()
					.clone()
					.children()
					.remove()
					.end()
					.text()
					.trim()
					.replace(/\s+/g, ' ');

				const url = new URL(
					$el.find('.rank-item-team a').attr('href') || '',
					BASE_VLR_URL,
				).href;

				rankings.push({
					country,
					logoUrl,
					rank,
					rating,
					team,
					url,
				});
			}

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
			const $ = parseHtml(html);

			// TODO(@nurodev): Move to `@valor/parser` package
			const stats: Array<z.infer<typeof StatSchema>> = [];
			const elements = $('table.wf-table tbody tr').toArray();

			for (const element of elements) {
				const $el = $(element);

				const agents = $el
					.find('.mod-agents img')
					.map((_, img) => {
						const src = $(img).attr('src') || '';
						return src.split('/').pop()?.replace('.png', '') || '';
					})
					.get();

				const assists = Number.parseInt($el.find('td').eq(18).text().trim(), 10);

				const assistsPerRound = Number.parseFloat(
					$el.find('td').eq(9).text().trim(),
				);

				const averageCombatScore = Number.parseFloat(
					$el.find('td').eq(4).text().trim(),
				);

				const averageDamagePerRound = Number.parseFloat(
					$el.find('td').eq(7).text().trim(),
				);

				const clutchSuccessPercentage = Number.parseFloat(
					$el.find('td').eq(13).text().trim().replace('%', ''),
				);

				const deaths = Number.parseInt($el.find('td').eq(17).text().trim(), 10);

				const firstDeaths = Number.parseInt(
					$el.find('td').eq(20).text().trim(),
					10,
				);

				const firstDeathsPerRound = Number.parseFloat(
					$el.find('td').eq(11).text().trim(),
				);

				const firstKills = Number.parseInt(
					$el.find('td').eq(19).text().trim(),
					10,
				);

				const firstKillsPerRound = Number.parseFloat(
					$el.find('td').eq(10).text().trim(),
				);

				const headshotPercentage = Number.parseFloat(
					$el.find('td').eq(12).text().trim().replace('%', ''),
				);

				const killDeathRatio = Number.parseFloat(
					$el.find('td').eq(5).text().trim(),
				);

				const kills = Number.parseInt($el.find('td').eq(16).text().trim(), 10);

				const killsPerRound = Number.parseFloat(
					$el.find('td').eq(8).text().trim(),
				);

				const maxKills = Number.parseInt($el.find('td').eq(15).text().trim(), 10);

				const org = $el.find('.stats-player-country').text().trim() || null;

				const player = $el
					.find('.mod-player div[style*="font-weight: 700"]')
					.text()
					.trim();

				const rating = Number.parseFloat($el.find('td').eq(3).text().trim());

				const rounds = Number.parseInt($el.find('td').eq(2).text().trim(), 10);

				const url = new URL(
					$el.find('.mod-player a').attr('href') || '',
					BASE_VLR_URL,
				).href;

				stats.push({
					agents,
					assists,
					assistsPerRound,
					averageCombatScore,
					averageDamagePerRound,
					clutchSuccessPercentage,
					deaths,
					firstDeaths,
					firstDeathsPerRound,
					firstKills,
					firstKillsPerRound,
					headshotPercentage,
					killDeathRatio,
					kills,
					killsPerRound,
					maxKills,
					org,
					player,
					rating,
					rounds,
					url,
				});
			}

			return c.json({
				data: stats,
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
