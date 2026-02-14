import { relations } from 'drizzle-orm';
import { integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { matchMaps } from '~/db/schema/match-maps';
import { players } from '~/db/schema/players';
import { teams } from '~/db/schema/teams';

export const playerMatchMapStats = sqliteTable(
	'player_match_map_stats',
	{
		acs: real('acs'),
		adr: real('adr'),
		agent: text('agent'),
		assists: integer('assists'),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		deaths: integer('deaths'),
		firstDeaths: integer('first_deaths'),
		firstKills: integer('first_kills'),
		hsPercent: real('hs_percent'),
		id: integer('id').primaryKey({ autoIncrement: true }),
		kast: real('kast'),
		kills: integer('kills'),
		mapId: integer('map_id')
			.notNull()
			.references(() => matchMaps.id),
		playerId: integer('player_id')
			.notNull()
			.references(() => players.id),
		plusMinus: integer('plus_minus'),
		teamId: integer('team_id').references(() => teams.id),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(table) => [uniqueIndex('player_map_stats_unique').on(table.mapId, table.playerId)],
);

export const playerMatchMapStatsRelations = relations(playerMatchMapStats, ({ one }) => ({
	map: one(matchMaps, {
		fields: [playerMatchMapStats.mapId],
		references: [matchMaps.id],
	}),
	player: one(players, {
		fields: [playerMatchMapStats.playerId],
		references: [players.id],
	}),
	team: one(teams, {
		fields: [playerMatchMapStats.teamId],
		references: [teams.id],
	}),
}));
