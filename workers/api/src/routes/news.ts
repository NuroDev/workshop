import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { articleQueries } from '~/db/queries';
import { SelectArticle } from '~/db/zod';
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

// ─── GET /news ───────────────────────────────────────────────────────

const listRoute = createRoute({
	method: 'get',
	middleware: [db(), rateLimit()],
	path: '/',
	request: {
		query: CursorPaginationQuery.extend({
			region: z.string().optional(),
		}),
	},
	responses: {
		200: {
			content: {
				'application/json': {
					schema: createPaginatedSchema(SelectArticle),
				},
			},
			description: 'List of news articles',
		},
	},
	tags: ['News'],
});

// ─── GET /news/:id ──────────────────────────────────────────────────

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
					schema: createDataSchema(SelectArticle),
				},
			},
			description: 'Article details',
		},
		404: {
			content: {
				'application/json': { schema: ErrorResponse },
			},
			description: 'Article not found',
		},
	},
	tags: ['News'],
});

export const newsRouter = app
	.openapi(listRoute, async (c) => {
		const { cursor, limit, region } = c.req.valid('query');
		const db = c.get('db');

		const items = await articleQueries.list(db, {
			cursor,
			limit,
			region,
		});
		const result = paginateResults(items, limit);
		return c.json(paginated(result.data, result.cursor));
	})
	.openapi(getRoute, async (c) => {
		const { id } = c.req.valid('param');
		const db = c.get('db');

		const article = await articleQueries.getById(db, id);
		if (!article)
			return c.json(
				{
					data: null,
					error: 'Article not found',
				},
				404,
			) as any;

		return c.json(success(article));
	});
