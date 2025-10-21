import { and, asc, desc, eq, gt, lt, or } from 'drizzle-orm';
import { z } from 'zod';

import type { getDb } from '~/db';
import { schema } from '~/db';
import type { SelectArticles } from '~/db/zod';
import { decodeCursor, encodeCursor } from '~/utils/cursor';

export const PaginatedNewsParamsSchema = z.object({
	cursor: z.string().nullish(),
	limit: z.coerce.number().int().positive().max(100).default(20),
	order: z.enum(['asc', 'desc']).default('desc'),
});

type PaginatedNewsParams = z.infer<typeof PaginatedNewsParamsSchema>;

/**
 * Fetches paginated news articles
 *
 * @param db - Database instance
 * @param params - Pagination parameters
 *
 * @returns PaginatedResult of SelectArticles or InvalidCursorError
 */
export async function queryPaginatedNews(
	db: ReturnType<typeof getDb>,
	params: PaginatedNewsParams,
): Promise<{
	data: Array<SelectArticles>;
	nextCursor: string | null;
} | null> {
	const { cursor, limit, order = 'desc' } = params;

	// Decode cursor if provided
	let cursorPublishedAt: Date | undefined;
	let cursorId: number | undefined;
	if (cursor) {
		const decoded = decodeCursor<{ publishedAt: string; id: number }>(cursor);
		if (
			!decoded ||
			typeof decoded.publishedAt !== 'string' ||
			typeof decoded.id !== 'number'
		)
			return null;

		cursorPublishedAt = new Date(decoded.publishedAt);
		cursorId = decoded.id;
	}

	// Build cursor filter based on order direction
	//  - `desc`: `publishedAt` < cursor OR (`publishedAt` = cursor AND id < cursor.id)
	//  - `asc`: `publishedAt` > cursor OR (`publishedAt` = cursor AND id > cursor.id)
	const cursorFilter =
		cursorPublishedAt && cursorId
			? order === 'desc'
				? or(
						lt(schema.articles.publishedAt, cursorPublishedAt),
						and(
							eq(schema.articles.publishedAt, cursorPublishedAt),
							lt(schema.articles.id, cursorId),
						),
					)
				: or(
						gt(schema.articles.publishedAt, cursorPublishedAt),
						and(
							eq(schema.articles.publishedAt, cursorPublishedAt),
							gt(schema.articles.id, cursorId),
						),
					)
			: undefined;

	// Fetch limit + 1 to check if there are more results
	const articles = await db
		.select({
			id: schema.articles.id,
			publishedAt: schema.articles.publishedAt,
			regionCode: schema.articles.regionCode,
			regionName: schema.articles.regionName,
			title: schema.articles.title,
			url: schema.articles.url,
		})
		.from(schema.articles)
		.where(cursorFilter)
		.orderBy(
			order === 'desc'
				? desc(schema.articles.publishedAt)
				: asc(schema.articles.publishedAt),
			order === 'desc' ? desc(schema.articles.id) : asc(schema.articles.id),
		)
		.limit(limit + 1);

	// Check if there are more results and create next cursor
	const hasMore = articles.length > limit;
	const data = hasMore ? articles.slice(0, limit) : articles;
	const nextCursor = hasMore
		? encodeCursor({
				id: data[data.length - 1].id,
				publishedAt: data[data.length - 1].publishedAt.toISOString(),
			})
		: null;

	return {
		data,
		nextCursor,
	};
}
