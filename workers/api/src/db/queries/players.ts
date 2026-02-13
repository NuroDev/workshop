import { and, desc, eq, like, lt } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from '../schema';

type DB = DrizzleD1Database<typeof schema>;

export const playerQueries = {
	getById(db: DB, id: number) {
		return db.query.players.findFirst({
			where: eq(schema.players.id, id),
			with: {
				team: true,
			},
		});
	},

	getRecentStats(db: DB, playerId: number, limit = 20) {
		return db.query.playerMatchMapStats.findMany({
			limit,
			orderBy: desc(schema.playerMatchMapStats.id),
			where: eq(schema.playerMatchMapStats.playerId, playerId),
			with: {
				map: {
					with: {
						match: {
							with: {
								event: true,
								team1: true,
								team2: true,
							},
						},
					},
				},
				team: true,
			},
		});
	},

	list(
		db: DB,
		options: {
			cursor?: number;
			limit?: number;
			search?: string;
			teamId?: number;
		} = {},
	) {
		const { cursor, limit = 25, search, teamId } = options;
		const conditions = [];

		if (search) {
			conditions.push(like(schema.players.name, `%${search}%`));
		}
		if (teamId) conditions.push(eq(schema.players.teamId, teamId));
		if (cursor) conditions.push(lt(schema.players.id, cursor));

		return db.query.players.findMany({
			limit: limit + 1,
			orderBy: desc(schema.players.id),
			where: conditions.length > 0 ? and(...conditions) : undefined,
			with: {
				team: true,
			},
		});
	},
};
