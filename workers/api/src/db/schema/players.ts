import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { playerMatchMapStats } from '~/db/schema/player-match-map-stats';
import { teams } from '~/db/schema/teams';

export const players = sqliteTable('players', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: integer('id').primaryKey(),
	name: text('name').notNull(),
	realName: text('real_name'),
	teamId: integer('team_id').references(() => teams.id),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url'),
});

export const playersRelations = relations(players, ({ many, one }) => ({
	stats: many(playerMatchMapStats),
	team: one(teams, {
		fields: [players.teamId],
		references: [teams.id],
	}),
}));
