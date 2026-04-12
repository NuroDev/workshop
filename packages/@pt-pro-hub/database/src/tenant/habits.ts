import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { clients } from './clients';

// ──────────────────────────────────────────
// Habit definitions
// ──────────────────────────────────────────

export const habits = sqliteTable('habits', {
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	daysOfWeek: text('days_of_week'),
	description: text('description'),
	id: text('id').primaryKey(),
	isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
	name: text('name').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

// ──────────────────────────────────────────
// Daily habit logs
// ──────────────────────────────────────────

export const habitLogs = sqliteTable('habit_logs', {
	completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
	date: text('date').notNull(),
	habitId: text('habit_id')
		.notNull()
		.references(() => habits.id, { onDelete: 'cascade' }),
	id: text('id').primaryKey(),
});

// ──────────────────────────────────────────
// Relations
// ──────────────────────────────────────────

export const habitsRelations = relations(habits, ({ many, one }) => ({
	client: one(clients, {
		fields: [habits.clientId],
		references: [clients.id],
	}),
	logs: many(habitLogs),
}));

export const habitLogsRelations = relations(habitLogs, ({ one }) => ({
	habit: one(habits, {
		fields: [habitLogs.habitId],
		references: [habits.id],
	}),
}));
