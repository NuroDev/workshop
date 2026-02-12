import { z } from 'zod';

export const CursorPaginationQuery = z.object({
	cursor: z.coerce.number().optional(),
	limit: z.coerce.number().min(1).max(100).default(25),
});

export type CursorPagination = z.infer<typeof CursorPaginationQuery>;

/**
 * Apply cursor-based pagination to a result set.
 * Assumes the query fetched `limit + 1` items and results are ordered by descending ID.
 */
export function paginateResults<T extends { id: number }>(
	items: Array<T>,
	limit: number,
): { cursor: number | null; data: Array<T> } {
	const hasMore = items.length > limit;
	const data = hasMore ? items.slice(0, limit) : items;
	const lastItem = data[data.length - 1];
	const cursor = hasMore && lastItem ? lastItem.id : null;

	return { cursor, data };
}
