import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import {
	EXERCISE_CATEGORIES,
	EXERCISE_DIFFICULTIES,
	MUSCLE_GROUPS,
	VIDEO_TYPES,
} from '../enums';
import { user } from './users';

export const exercises = sqliteTable('exercises', {
	category: text('category', { enum: EXERCISE_CATEGORIES }).notNull(),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	createdBy: text('created_by').references(() => user.id),
	description: text('description'),
	difficulty: text('difficulty', { enum: EXERCISE_DIFFICULTIES }),
	equipment: text('equipment'),
	id: text('id').primaryKey(),
	instructions: text('instructions'),
	isGlobal: integer('is_global', { mode: 'boolean' }).notNull().default(false),
	name: text('name').notNull(),
	primaryMuscleGroup: text('primary_muscle_group', { enum: MUSCLE_GROUPS }),
	secondaryMuscleGroups: text('secondary_muscle_groups'),
	thumbnailUrl: text('thumbnail_url'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	videoType: text('video_type', { enum: VIDEO_TYPES }),
	videoUrl: text('video_url'),
});
