import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { matchMapScores } from './match-map-scores';
import { matches } from './matches';
import { playerMatchMapStats } from './player-match-map-stats';

export const matchMaps = sqliteTable(
	'match_maps',
	{
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		duration: integer('duration'),
		id: integer('id').primaryKey({ autoIncrement: true }),
		mapName: text('map_name'),
		mapNumber: integer('map_number').notNull(),
		matchId: integer('match_id')
			.notNull()
			.references(() => matches.id),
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
	teamScores: many(matchMapScores),
}));
