import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { eventQueries } from '~/db/queries';
import { SelectEvent } from '~/db/zod';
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

// ─── GET /events ─────────────────────────────────────────────────────

const listRoute = createRoute({
	method: 'get',
	middleware: [db(), rateLimit()],
	path: '/',
	request: {
		query: CursorPaginationQuery.extend({
			region: z.string().optional(),
			status: z.enum(['upcoming', 'ongoing', 'completed']).optional(),
			tier: z.string().optional(),
		}),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: createPaginatedSchema(SelectEvent),
				},
			},
			description: 'List of events',
		},
	},
	tags: ['Events'],
});

// ─── GET /events/:id ────────────────────────────────────────────────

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
					schema: createDataSchema(SelectEvent),
				},
			},
			description: 'Event details',
		},
		404: {
			content: {
				'application/json': { schema: ErrorResponse },
			},
			description: 'Event not found',
		},
	},
	tags: ['Events'],
});

export const eventsRouter = app
	.openapi(listRoute, async (c) => {
		const { cursor, limit, region, status, tier } = c.req.valid('query');
		const db = c.get('db');

		const items = await eventQueries.list(db, {
			cursor,
			limit,
			region,
			status,
			tier,
		});
		const result = paginateResults(items, limit);
		return c.json(paginated(result.data, result.cursor));
	})
	.openapi(getRoute, async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const event = await eventQueries.getById(db, id);
		if (!event)
			return c.json(
				{
					data: null,
					error: 'Event not found',
				},
				404,
			) as any;

		return c.json(success(event));
	});
