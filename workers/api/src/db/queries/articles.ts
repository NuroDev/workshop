import { and, desc, eq, lt } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from '../schema';

type DB = DrizzleD1Database<typeof schema>;

export const articleQueries = {
	getById(db: DB, id: number) {
		return db.query.articles.findFirst({
			where: eq(schema.articles.id, id),
		});
	},

	list(
		db: DB,
		options: {
			cursor?: number;
			limit?: number;
			region?: string;
		} = {},
	) {
		const { cursor, limit = 25, region } = options;
		const conditions = [];

		if (region) conditions.push(eq(schema.articles.region, region));
		if (cursor) conditions.push(lt(schema.articles.id, cursor));

		return db.query.articles.findMany({
			limit: limit + 1,
			orderBy: desc(schema.articles.id),
			where: conditions.length > 0 ? and(...conditions) : undefined,
		});
	},
};
