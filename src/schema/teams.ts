import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { matchTeams } from './match-teams';
import { players } from './players';

export const teams = sqliteTable('teams', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: integer('id').primaryKey(),
	logo: text('logo'),
	name: text('name').notNull(),
	region: text('region'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url'),
});

export const teamsRelations = relations(teams, ({ many }) => ({
	matchTeams: many(matchTeams),
	players: many(players),
}));
