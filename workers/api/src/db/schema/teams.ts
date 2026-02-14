import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { matches } from '~/db/schema/matches';
import { players } from '~/db/schema/players';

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
	matchesAsTeam1: many(matches, { relationName: 'team1' }),
	matchesAsTeam2: many(matches, { relationName: 'team2' }),
	players: many(players),
}));
