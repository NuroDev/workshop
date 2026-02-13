import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { matchQueries } from '~/db/queries';
import {
	SelectEvent,
	SelectMatch,
	SelectMatchMap,
	SelectPlayer,
	SelectPlayerMatchMapStats,
	SelectTeam,
} from '~/db/zod';
import { db } from '~/middleware/db';
import { rateLimit } from '~/middleware/rate-limit';
import type { AppBindings } from '~/types';
import { CursorPaginationQuery, paginateResults } from '~/utils/pagination';
import {
	createDataSchema,
	createPaginatedSchema,
	ErrorResponse,
	paginated,
	success,
} from '~/utils/response';

const app = new OpenAPIHono<AppBindings>();

const MatchListItem = SelectMatch.extend({
	event: SelectEvent.nullable(),
	team1: SelectTeam.nullable(),
	team2: SelectTeam.nullable(),
});

const MatchDetail = SelectMatch.extend({
	event: SelectEvent.nullable(),
	maps: z.array(
		SelectMatchMap.extend({
			playerStats: z.array(
				SelectPlayerMatchMapStats.extend({
					player: SelectPlayer.nullable(),
					team: SelectTeam.nullable(),
				}),
			),
		}),
	),
	team1: SelectTeam.nullable(),
	team2: SelectTeam.nullable(),
});

// ─── GET /matches ────────────────────────────────────────────────────

const listRoute = createRoute({
	method: 'get',
	middleware: [db(), rateLimit()],
	path: '/',
	request: {
		query: CursorPaginationQuery.extend({
			eventId: z.coerce.number().optional(),
			status: z.enum(['upcoming', 'live', 'completed']).optional(),
			teamId: z.coerce.number().optional(),
		}),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: createPaginatedSchema(MatchListItem),
				},
			},
			description: 'List of matches',
		},
	},
	tags: ['Matches'],
});

// ─── GET /matches/live ──────────────────────────────────────────────

const liveRoute = createRoute({
	method: 'get',
	middleware: [db(), rateLimit()],
	path: '/live',
	responses: {
		200: {
			content: {
				'application/json': {
					schema: createDataSchema(z.array(MatchListItem)),
				},
			},
			description: 'Currently live matches',
		},
	},
	tags: ['Matches'],
});

// ─── GET /matches/:id ───────────────────────────────────────────────

const getRoute = createRoute({
	method: 'get',
	middleware: [db(), rateLimit()],
	path: '/{id}',
	request: {
		params: z.object({ id: z.coerce.number() }),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: createDataSchema(MatchDetail),
				},
			},
			description: 'Match details with maps and player stats',
		},
		404: {
			content: {
				'application/json': { schema: ErrorResponse },
			},
			description: 'Match not found',
		},
	},
	tags: ['Matches'],
});

export const matchesRouter = app
	.openapi(liveRoute, async (c) => {
		const db = c.get('db');

		const matches = await matchQueries.listLive(db);
		return c.json(success(matches));
	})
	.openapi(listRoute, async (c) => {
		const { cursor, eventId, limit, status, teamId } = c.req.valid('query');
		const db = c.get('db');

		const items = await matchQueries.list(db, {
			cursor,
			eventId,
			limit,
			status,
			teamId,
		});
		const result = paginateResults(items, limit);
		return c.json(paginated(result.data, result.cursor));
	})
	.openapi(getRoute, async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const match = await matchQueries.getById(db, id);
		if (!match)
			return c.json(
				{
					data: null,
					error: 'Match not found',
				},
				404,
			) as any;

		return c.json(success(match));
	});
