import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { EXERCISE_DIFFICULTIES, SECTION_TYPES, WORKOUT_TYPES } from '../enums';
import { exercises } from './exercises';
import { user } from './users';

export const workouts = sqliteTable('workouts', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	createdBy: text('created_by').references(() => user.id),
	description: text('description'),
	difficulty: text('difficulty', { enum: EXERCISE_DIFFICULTIES }),
	estimatedDuration: integer('estimated_duration'),
	id: text('id').primaryKey(),
	isTemplate: integer('is_template', { mode: 'boolean' }).notNull().default(false),
	name: text('name').notNull(),
	type: text('type', { enum: WORKOUT_TYPES }),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

export const workoutSections = sqliteTable('workout_sections', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	restBetweenRounds: integer('rest_between_rounds'),
	rounds: integer('rounds').default(1),
	sortOrder: integer('sort_order').notNull(),
	type: text('type', { enum: SECTION_TYPES }).notNull().default('normal'),
	workoutId: text('workout_id')
		.notNull()
		.references(() => workouts.id, { onDelete: 'cascade' }),
});

export const workoutExercises = sqliteTable('workout_exercises', {
	duration: integer('duration'),
	exerciseId: text('exercise_id')
		.notNull()
		.references(() => exercises.id),
	id: text('id').primaryKey(),
	notes: text('notes'),
	reps: text('reps'),
	restAfter: integer('rest_after'),
	rpe: integer('rpe'),
	sectionId: text('section_id')
		.notNull()
		.references(() => workoutSections.id, { onDelete: 'cascade' }),
	sets: integer('sets'),
	sortOrder: integer('sort_order').notNull(),
	tempo: text('tempo'),
	weight: text('weight'),
});

// ──────────────────────────────────────────
// Relations
// ──────────────────────────────────────────

export const workoutsRelations = relations(workouts, ({ many, one }) => ({
	createdByUser: one(user, {
		fields: [workouts.createdBy],
		references: [user.id],
	}),
	sections: many(workoutSections),
}));

export const workoutSectionsRelations = relations(workoutSections, ({ many, one }) => ({
	exercises: many(workoutExercises),
	workout: one(workouts, {
		fields: [workoutSections.workoutId],
		references: [workouts.id],
	}),
}));

export const workoutExercisesRelations = relations(workoutExercises, ({ one }) => ({
	exercise: one(exercises, {
		fields: [workoutExercises.exerciseId],
		references: [exercises.id],
	}),
	section: one(workoutSections, {
		fields: [workoutExercises.sectionId],
		references: [workoutSections.id],
	}),
}));
