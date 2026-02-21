import { relations } from 'drizzle-orm';
import { integer, sqliteTable, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { matches } from './matches';
import { teams } from './teams';

export const matchTeams = sqliteTable(
	'match_teams',
	{
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
		id: integer('id').primaryKey({ autoIncrement: true }),
		matchId: integer('match_id')
			.notNull()
			.references(() => matches.id),
		position: integer('position').notNull(),
		score: integer('score'),
		teamId: integer('team_id')
			.notNull()
			.references(() => teams.id),
		updatedAt: integer('updated_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(table) => [
		uniqueIndex('match_teams_match_position_unique').on(
			table.matchId,
			table.position,
		),
		uniqueIndex('match_teams_match_team_unique').on(table.matchId, table.teamId),
	],
);

export const matchTeamsRelations = relations(matchTeams, ({ one }) => ({
	match: one(matches, {
		fields: [matchTeams.matchId],
		references: [matches.id],
	}),
	team: one(teams, {
		fields: [matchTeams.teamId],
		references: [teams.id],
	}),
}));
