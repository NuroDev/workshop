import { and, desc, eq, like, lt, or } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from '../schema';

type DB = DrizzleD1Database<typeof schema>;

export const teamQueries = {
	getById(db: DB, id: number) {
		return db.query.teams.findFirst({
			where: eq(schema.teams.id, id),
			with: {
				players: true,
			},
		});
	},

	list(
		db: DB,
		options: {
			cursor?: number;
			limit?: number;
			search?: string;
		} = {},
	) {
		const { cursor, limit = 25, search } = options;
		const conditions = [];

		if (search) {
			conditions.push(like(schema.teams.name, `%${search}%`));
		}
		if (cursor) conditions.push(lt(schema.teams.id, cursor));

		return db.query.teams.findMany({
			limit: limit + 1,
			orderBy: desc(schema.teams.id),
			where: conditions.length > 0 ? and(...conditions) : undefined,
		});
	},

	getRecentMatches(db: DB, teamId: number, limit = 10) {
		return db.query.matches.findMany({
			limit,
			orderBy: desc(schema.matches.id),
			where: or(
				eq(schema.matches.team1Id, teamId),
				eq(schema.matches.team2Id, teamId),
			),
			with: {
				event: true,
				team1: true,
				team2: true,
			},
		});
	},
};
