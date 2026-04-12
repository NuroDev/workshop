import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { ATTENDEE_STATUSES, SESSION_STATUSES, SESSION_TYPES } from '../enums';
import { clients } from './clients';
import { user } from './users';
import { workouts } from './workouts';

export const sessions = sqliteTable('sessions', {
	cancellationReason: text('cancellation_reason'),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	duration: integer('duration').notNull(),
	googleCalendarEventId: text('google_calendar_event_id'),
	id: text('id').primaryKey(),
	location: text('location'),
	notes: text('notes'),
	scheduledAt: integer('scheduled_at', { mode: 'timestamp' }).notNull(),
	status: text('status', { enum: SESSION_STATUSES }).notNull().default('scheduled'),
	title: text('title').notNull(),
	trainerId: text('trainer_id')
		.notNull()
		.references(() => user.id),
	trainerNotes: text('trainer_notes'),
	type: text('type', { enum: SESSION_TYPES }).notNull().default('one_on_one'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	workoutId: text('workout_id').references(() => workouts.id),
});

export const sessionAttendees = sqliteTable('session_attendees', {
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id),
	id: text('id').primaryKey(),
	sessionId: text('session_id')
		.notNull()
		.references(() => sessions.id, { onDelete: 'cascade' }),
	status: text('status', { enum: ATTENDEE_STATUSES }).notNull().default('invited'),
});

// ──────────────────────────────────────────
// Relations
// ──────────────────────────────────────────

export const sessionsRelations = relations(sessions, ({ many, one }) => ({
	attendees: many(sessionAttendees),
	client: one(clients, {
		fields: [sessions.clientId],
		references: [clients.id],
	}),
	trainer: one(user, {
		fields: [sessions.trainerId],
		references: [user.id],
	}),
	workout: one(workouts, {
		fields: [sessions.workoutId],
		references: [workouts.id],
	}),
}));

export const sessionAttendeesRelations = relations(sessionAttendees, ({ one }) => ({
	client: one(clients, {
		fields: [sessionAttendees.clientId],
		references: [clients.id],
	}),
	session: one(sessions, {
		fields: [sessionAttendees.sessionId],
		references: [sessions.id],
	}),
}));
