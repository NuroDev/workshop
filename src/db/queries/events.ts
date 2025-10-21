import { and, asc, desc, eq, gt, lt, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import type { getDb } from '~/db';
import { schema } from '~/db';
import type { SelectEvent } from '~/db/zod';
import { EventStatusEnum, EventTierEnum } from '~/parsers/events';
import { decodeCursor, encodeCursor } from '~/utils/cursor';

export const PaginatedEventsParamsSchema = z.object({
	cursor: z.string().nullish(),
	limit: z.coerce.number().int().positive().max(100).default(20),
	order: z.enum(['asc', 'desc']).default('asc'),
	status: EventStatusEnum.optional(),
	tier: EventTierEnum.default('vct'),
});

type PaginatedEventsParams = z.infer<typeof PaginatedEventsParamsSchema>;

/**
 * Fetches paginated events with filters
 *
 * @param db - Database instance
 * @param params - Pagination and filter parameters
 *
 * @returns PaginatedResult of SelectEvent or InvalidCursorError
 */
export async function queryPaginatedEvents(
	db: ReturnType<typeof getDb>,
	params: PaginatedEventsParams,
): Promise<{
	data: Array<SelectEvent>;
	nextCursor: string | null;
} | null> {
	const { cursor, limit, order = 'asc', status, tier } = params;

	// Decode cursor if provided
	let cursorId: number | undefined;
	if (cursor) {
		const decoded = decodeCursor<{ id: number }>(cursor);
		if (!decoded || typeof decoded.id !== 'number') return null;
		cursorId = decoded.id;
	}

	// Build filters with cursor condition based on order
	const cursorCondition = cursorId
		? order === 'asc'
			? gt(schema.events.id, cursorId)
			: lt(schema.events.id, cursorId)
		: undefined;

	const filters: Array<SQL | undefined> = [
		status ? eq(schema.events.status, status) : undefined,
		tier ? eq(schema.events.tier, tier) : undefined,
		cursorCondition,
	].filter((v) => v !== undefined);

	// Fetch limit + 1 to check if there are more results
	const events = await db
		.select({
			dateEnd: schema.events.dateEnd,
			dateStart: schema.events.dateStart,
			id: schema.events.id,
			logo: schema.events.logo,
			prize: schema.events.prize,
			regionCode: schema.events.regionCode,
			regionName: schema.events.regionName,
			status: schema.events.status,
			tier: schema.events.tier,
			title: schema.events.title,
			url: schema.events.url,
		})
		.from(schema.events)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(order === 'asc' ? asc(schema.events.id) : desc(schema.events.id))
		.limit(limit + 1);

	// Check if there are more results & create next cursor
	const hasMore = events.length > limit;
	const data = hasMore ? events.slice(0, limit) : events;
	const nextCursor = hasMore ? encodeCursor({ id: data[data.length - 1].id }) : null;

	return {
		data,
		nextCursor,
	};
}
