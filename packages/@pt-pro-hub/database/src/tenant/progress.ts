import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { PHOTO_ANGLES } from '../enums';
import { clients } from './clients';
import { exercises } from './exercises';
import { sessions } from './sessions';

// ──────────────────────────────────────────
// Body measurements
// ──────────────────────────────────────────

export const bodyMeasurements = sqliteTable('body_measurements', {
	bicepLeft: integer('bicep_left'),
	bicepRight: integer('bicep_right'),
	bodyFatPercentage: integer('body_fat_pct'),
	calfLeft: integer('calf_left'),
	calfRight: integer('calf_right'),
	chest: integer('chest'),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	hips: integer('hips'),
	id: text('id').primaryKey(),
	measuredAt: integer('measured_at', { mode: 'timestamp' }).notNull(),
	notes: text('notes'),
	thighLeft: integer('thigh_left'),
	thighRight: integer('thigh_right'),
	waist: integer('waist'),
	weight: integer('weight'),
});

// ──────────────────────────────────────────
// Progress photos
// ──────────────────────────────────────────

export const progressPhotos = sqliteTable('progress_photos', {
	angle: text('angle', { enum: PHOTO_ANGLES }),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: text('id').primaryKey(),
	photoUrl: text('photo_url').notNull(),
	takenAt: integer('taken_at', { mode: 'timestamp' }).notNull(),
});

// ──────────────────────────────────────────
// Exercise logs (actual performance)
// ──────────────────────────────────────────

export const exerciseLogs = sqliteTable('exercise_logs', {
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	exerciseId: text('exercise_id')
		.notNull()
		.references(() => exercises.id),
	id: text('id').primaryKey(),
	notes: text('notes'),
	performedAt: integer('performed_at', { mode: 'timestamp' }).notNull(),
	sessionId: text('session_id').references(() => sessions.id),
	sets: text('sets'),
});

// ──────────────────────────────────────────
// Personal records
// ──────────────────────────────────────────

export const personalRecords = sqliteTable('personal_records', {
	achievedAt: integer('achieved_at', { mode: 'timestamp' }).notNull(),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	exerciseId: text('exercise_id')
		.notNull()
		.references(() => exercises.id),
	exerciseLogId: text('exercise_log_id').references(() => exerciseLogs.id),
	id: text('id').primaryKey(),
	reps: integer('reps'),
	type: text('type', { enum: ['1rm', 'max_reps', 'max_weight'] }).notNull(),
	weight: integer('weight'),
});

// ──────────────────────────────────────────
// Relations
// ──────────────────────────────────────────

export const bodyMeasurementsRelations = relations(bodyMeasurements, ({ one }) => ({
	client: one(clients, {
		fields: [bodyMeasurements.clientId],
		references: [clients.id],
	}),
}));

export const progressPhotosRelations = relations(progressPhotos, ({ one }) => ({
	client: one(clients, {
		fields: [progressPhotos.clientId],
		references: [clients.id],
	}),
}));

export const exerciseLogsRelations = relations(exerciseLogs, ({ one }) => ({
	client: one(clients, {
		fields: [exerciseLogs.clientId],
		references: [clients.id],
	}),
	exercise: one(exercises, {
		fields: [exerciseLogs.exerciseId],
		references: [exercises.id],
	}),
}));

export const personalRecordsRelations = relations(personalRecords, ({ one }) => ({
	client: one(clients, {
		fields: [personalRecords.clientId],
		references: [clients.id],
	}),
	exercise: one(exercises, {
		fields: [personalRecords.exerciseId],
		references: [exercises.id],
	}),
}));
