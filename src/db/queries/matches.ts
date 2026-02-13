import { and, desc, eq, lt } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from '../schema';

type DB = DrizzleD1Database<typeof schema>;

export const matchQueries = {
	getById(db: DB, id: number) {
		return db.query.matches.findFirst({
			where: eq(schema.matches.id, id),
			with: {
				event: true,
				maps: {
					orderBy: schema.matchMaps.mapNumber,
					with: {
						playerStats: {
							with: {
								player: true,
								team: true,
							},
						},
					},
				},
				team1: true,
				team2: true,
			},
		});
	},

	list(
		db: DB,
		options: {
			cursor?: number;
			eventId?: number;
			limit?: number;
			status?: 'upcoming' | 'live' | 'completed';
			teamId?: number;
		} = {},
	) {
		const { cursor, eventId, limit = 25, status, teamId } = options;
		const conditions = [];

		if (status) conditions.push(eq(schema.matches.status, status));
		if (eventId) conditions.push(eq(schema.matches.eventId, eventId));
		if (teamId) {
			conditions.push(eq(schema.matches.team1Id, teamId));
		}
		if (cursor) conditions.push(lt(schema.matches.id, cursor));

		return db.query.matches.findMany({
			limit: limit + 1,
			orderBy: desc(schema.matches.id),
			where: conditions.length > 0 ? and(...conditions) : undefined,
			with: {
				event: true,
				team1: true,
				team2: true,
			},
		});
	},

	listLive(db: DB) {
		return db.query.matches.findMany({
			orderBy: desc(schema.matches.id),
			where: eq(schema.matches.status, 'live'),
			with: {
				event: true,
				team1: true,
				team2: true,
			},
		});
	},
};
