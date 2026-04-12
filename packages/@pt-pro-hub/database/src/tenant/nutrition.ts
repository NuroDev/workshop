import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { MACRO_TARGET_TYPES } from '../enums';
import { clients } from './clients';
import { user } from './users';

// ──────────────────────────────────────────
// Macro targets (training vs rest day)
// ──────────────────────────────────────────

export const macroTargets = sqliteTable('macro_targets', {
	calories: integer('calories'),
	carbs: integer('carbs'),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	fat: integer('fat'),
	id: text('id').primaryKey(),
	protein: integer('protein'),
	type: text('type', { enum: MACRO_TARGET_TYPES }).notNull().default('training'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

// ──────────────────────────────────────────
// Daily macro logs
// ──────────────────────────────────────────

export const dailyMacroLogs = sqliteTable('daily_macro_logs', {
	calories: integer('calories'),
	carbs: integer('carbs'),
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	date: text('date').notNull(),
	fat: integer('fat'),
	id: text('id').primaryKey(),
	notes: text('notes'),
	protein: integer('protein'),
});

// ──────────────────────────────────────────
// Meal plans
// ──────────────────────────────────────────

export const mealPlans = sqliteTable('meal_plans', {
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	createdBy: text('created_by').references(() => user.id),
	description: text('description'),
	endDate: text('end_date'),
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	startDate: text('start_date'),
	status: text('status', { enum: ['active', 'archived', 'draft'] })
		.notNull()
		.default('draft'),
	targetCalories: integer('target_calories'),
	targetCarbs: integer('target_carbs'),
	targetFat: integer('target_fat'),
	targetProtein: integer('target_protein'),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

export const meals = sqliteTable('meals', {
	dayOfWeek: integer('day_of_week'),
	id: text('id').primaryKey(),
	mealPlanId: text('meal_plan_id')
		.notNull()
		.references(() => mealPlans.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	notes: text('notes'),
	sortOrder: integer('sort_order').notNull(),
});

export const mealItems = sqliteTable('meal_items', {
	calories: integer('calories'),
	carbs: integer('carbs'),
	fat: integer('fat'),
	id: text('id').primaryKey(),
	mealId: text('meal_id')
		.notNull()
		.references(() => meals.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	protein: integer('protein'),
	quantity: text('quantity'),
	sortOrder: integer('sort_order').notNull(),
	unit: text('unit'),
});

// ──────────────────────────────────────────
// Supplements
// ──────────────────────────────────────────

export const supplements = sqliteTable('supplements', {
	clientId: text('client_id')
		.notNull()
		.references(() => clients.id, { onDelete: 'cascade' }),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	dosage: text('dosage'),
	frequency: text('frequency'),
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	notes: text('notes'),
	reminderTime: text('reminder_time'),
});

// ──────────────────────────────────────────
// Relations
// ──────────────────────────────────────────

export const macroTargetsRelations = relations(macroTargets, ({ one }) => ({
	client: one(clients, {
		fields: [macroTargets.clientId],
		references: [clients.id],
	}),
}));

export const mealPlansRelations = relations(mealPlans, ({ many, one }) => ({
	client: one(clients, {
		fields: [mealPlans.clientId],
		references: [clients.id],
	}),
	meals: many(meals),
}));

export const mealsRelations = relations(meals, ({ many, one }) => ({
	items: many(mealItems),
	mealPlan: one(mealPlans, {
		fields: [meals.mealPlanId],
		references: [mealPlans.id],
	}),
}));

export const mealItemsRelations = relations(mealItems, ({ one }) => ({
	meal: one(meals, {
		fields: [mealItems.mealId],
		references: [meals.id],
	}),
}));
