import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { events } from '~/db/schema/events';
import { matchMaps } from '~/db/schema/match-maps';
import { teams } from '~/db/schema/teams';

export const matches = sqliteTable('matches', {
	bestOf: integer('best_of'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	eventId: integer('event_id').references(() => events.id),
	id: integer('id').primaryKey(),
	patch: text('patch'),
	scheduledAt: text('scheduled_at'),
	scoreTeam1: integer('score_team1'),
	scoreTeam2: integer('score_team2'),
	status: text('status', {
		enum: ['upcoming', 'live', 'completed'],
	}),
	team1Id: integer('team1_id').references(() => teams.id),
	team2Id: integer('team2_id').references(() => teams.id),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});

export const matchesRelations = relations(matches, ({ many, one }) => ({
	event: one(events, {
		fields: [matches.eventId],
		references: [events.id],
	}),
	maps: many(matchMaps),
	team1: one(teams, {
		fields: [matches.team1Id],
		references: [teams.id],
		relationName: 'team1',
	}),
	team2: one(teams, {
		fields: [matches.team2Id],
		references: [teams.id],
		relationName: 'team2',
	}),
}));
