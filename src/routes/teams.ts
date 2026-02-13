import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { teamQueries } from '~/db/queries';
import { SelectEvent, SelectMatch, SelectPlayer, SelectTeam } from '~/db/zod';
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

const TeamDetail = SelectTeam.extend({
	players: z.array(SelectPlayer),
});

// ─── GET /teams ──────────────────────────────────────────────────────

const listRoute = createRoute({
	method: 'get',
	middleware: [db(), rateLimit()],
	path: '/',
	request: {
		query: CursorPaginationQuery.extend({
			search: z.string().optional(),
		}),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: createPaginatedSchema(SelectTeam),
				},
			},
			description: 'List of teams',
		},
	},
	tags: ['Teams'],
});

// ─── GET /teams/:id ─────────────────────────────────────────────────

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
					schema: createDataSchema(
						TeamDetail.extend({
							recentMatches: z.array(
								SelectMatch.extend({
									event: SelectEvent.nullable(),
									team1: SelectTeam.nullable(),
									team2: SelectTeam.nullable(),
								}),
							),
						}),
					),
				},
			},
			description: 'Team details with recent matches',
		},
		404: {
			content: {
				'application/json': { schema: ErrorResponse },
			},
			description: 'Team not found',
		},
	},
	tags: ['Teams'],
});

export const teamsRouter = app
	.openapi(listRoute, async (c) => {
		const { cursor, limit, search } = c.req.valid('query');
		const db = c.get('db');

		const items = await teamQueries.list(db, {
			cursor,
			limit,
			search,
		});
		const result = paginateResults(items, limit);

		return c.json(paginated(result.data, result.cursor));
	})
	.openapi(getRoute, async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const team = await teamQueries.getById(db, id);
		if (!team)
			return c.json(
				{
					data: null,
					error: 'Team not found',
				},
				404,
			) as any;

		const recentMatches = await teamQueries.getRecentMatches(db, id);
		return c.json(
			success({
				...team,
				recentMatches,
			}),
		);
	});
