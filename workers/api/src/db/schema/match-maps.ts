import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { matches } from '~/db/schema/matches';
import { playerMatchMapStats } from '~/db/schema/player-match-map-stats';

export const matchMaps = sqliteTable(
	'match_maps',
	{
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		duration: text('duration'),
		id: integer('id').primaryKey({ autoIncrement: true }),
		mapName: text('map_name'),
		mapNumber: integer('map_number').notNull(),
		matchId: integer('match_id')
			.notNull()
			.references(() => matches.id),
		scoreTeam1: integer('score_team1'),
		scoreTeam1Atk: integer('score_team1_atk'),
		scoreTeam1Def: integer('score_team1_def'),
		scoreTeam1Ot: integer('score_team1_ot'),
		scoreTeam2: integer('score_team2'),
		scoreTeam2Atk: integer('score_team2_atk'),
		scoreTeam2Def: integer('score_team2_def'),
		scoreTeam2Ot: integer('score_team2_ot'),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(table) => [
		uniqueIndex('match_maps_match_map_unique').on(table.matchId, table.mapNumber),
	],
);

export const matchMapsRelations = relations(matchMaps, ({ many, one }) => ({
	match: one(matches, {
		fields: [matchMaps.matchId],
		references: [matches.id],
	}),
	playerStats: many(playerMatchMapStats),
}));
