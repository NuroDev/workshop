import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { EVENT_STATUSES, EVENT_TIERS } from '../enums';
import { matches } from './matches';

export const events = sqliteTable('events', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	dateEnd: text('date_end'),
	dateStart: text('date_start'),
	id: integer('id').primaryKey(),
	logo: text('logo'),
	prize: text('prize'),
	region: text('region'),
	status: text('status', { enum: EVENT_STATUSES }),
	tier: text('tier', { enum: EVENT_TIERS }),
	title: text('title').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	url: text('url').notNull(),
});

export const eventsRelations = relations(events, ({ many }) => ({
	matches: many(matches),
}));
