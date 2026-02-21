import { relations } from 'drizzle-orm';
import { integer, sqliteTable, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { matchMaps } from './match-maps';

export const matchMapScores = sqliteTable(
	'match_map_scores',
	{
		attack: integer('attack'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		defense: integer('defense'),
		id: integer('id').primaryKey({ autoIncrement: true }),
		mapId: integer('map_id')
			.notNull()
			.references(() => matchMaps.id),
		overtime: integer('overtime'),
		position: integer('position').notNull(),
		total: integer('total'),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(table) => [
		uniqueIndex('match_map_scores_map_position_unique').on(
			table.mapId,
			table.position,
		),
	],
);

export const matchMapScoresRelations = relations(matchMapScores, ({ one }) => ({
	map: one(matchMaps, {
		fields: [matchMapScores.mapId],
		references: [matchMaps.id],
	}),
}));
