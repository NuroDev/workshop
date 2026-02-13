import { and, desc, eq, lt } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from '../schema';

type DB = DrizzleD1Database<typeof schema>;

export const eventQueries = {
	getById(db: DB, id: number) {
		return db.query.events.findFirst({
			where: eq(schema.events.id, id),
		});
	},

	list(
		db: DB,
		options: {
			cursor?: number;
			limit?: number;
			region?: string;
			status?: 'upcoming' | 'ongoing' | 'completed';
			tier?: string;
		} = {},
	) {
		const { cursor, limit = 25, region, status, tier } = options;
		const conditions = [];

		if (tier) conditions.push(eq(schema.events.tier, tier));
		if (status) conditions.push(eq(schema.events.status, status));
		if (region) conditions.push(eq(schema.events.region, region));
		if (cursor) conditions.push(lt(schema.events.id, cursor));

		return db.query.events.findMany({
			limit: limit + 1,
			orderBy: desc(schema.events.id),
			where: conditions.length > 0 ? and(...conditions) : undefined,
		});
	},
};
