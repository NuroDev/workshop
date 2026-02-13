import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { playerQueries } from '~/db/queries';
import { SelectPlayer, SelectTeam } from '~/db/zod';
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

const PlayerListItem = SelectPlayer.extend({
	team: SelectTeam.nullable(),
});

// ─── GET /players ────────────────────────────────────────────────────

const listRoute = createRoute({
	method: 'get',
	middleware: [db(), rateLimit()],
	path: '/',
	request: {
		query: CursorPaginationQuery.extend({
			search: z.string().optional(),
			teamId: z.coerce.number().optional(),
		}),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: createPaginatedSchema(PlayerListItem),
				},
			},
			description: 'List of players',
		},
	},
	tags: ['Players'],
});

// ─── GET /players/:id ───────────────────────────────────────────────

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
						PlayerListItem.extend({
							recentStats: z.array(z.any()),
						}),
					),
				},
			},
			description: 'Player details with recent stats',
		},
		404: {
			content: {
				'application/json': { schema: ErrorResponse },
			},
			description: 'Player not found',
		},
	},
	tags: ['Players'],
});

export const playersRouter = app
	.openapi(listRoute, async (c) => {
		const { cursor, limit, search, teamId } = c.req.valid('query');
		const db = c.get('db');

		const items = await playerQueries.list(db, {
			cursor,
			limit,
			search,
			teamId,
		});
		const result = paginateResults(items, limit);
		return c.json(paginated(result.data, result.cursor));
	})
	.openapi(getRoute, async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const player = await playerQueries.getById(db, id);
		if (!player)
			return c.json(
				{
					data: null,
					error: 'Player not found',
				},
				404,
			) as any;

		const recentStats = await playerQueries.getRecentStats(db, id);
		return c.json(
			success({
				...player,
				recentStats,
			}),
		);
	});
