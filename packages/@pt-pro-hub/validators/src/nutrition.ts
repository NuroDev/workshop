import { z } from 'zod';

// ── Macro targets ──

export const CreateMacroTargetSchema = z.object({
	calories: z.number().int().positive().optional(),
	carbs: z.number().int().min(0).optional(),
	fat: z.number().int().min(0).optional(),
	protein: z.number().int().min(0).optional(),
	type: z.enum(['rest', 'training']).default('training'),
});

export const UpdateMacroTargetSchema = CreateMacroTargetSchema.partial();

// ── Daily macro logs ──

export const CreateDailyMacroLogSchema = z.object({
	calories: z.number().int().min(0).optional(),
	carbs: z.number().int().min(0).optional(),
	date: z.string().date(),
	fat: z.number().int().min(0).optional(),
	notes: z.string().max(1000).optional(),
	protein: z.number().int().min(0).optional(),
});

// ── Meal plans ──

const MealItemSchema = z.object({
	calories: z.number().int().min(0).optional(),
	carbs: z.number().int().min(0).optional(),
	fat: z.number().int().min(0).optional(),
	name: z.string().min(1).max(255),
	protein: z.number().int().min(0).optional(),
	quantity: z.string().max(50).optional(),
	sortOrder: z.number().int().min(0),
	unit: z.string().max(50).optional(),
});

const MealSchema = z.object({
	dayOfWeek: z.number().int().min(0).max(6).optional(),
	items: z.array(MealItemSchema).optional(),
	name: z.string().min(1).max(255),
	notes: z.string().max(1000).optional(),
	sortOrder: z.number().int().min(0),
});

export const CreateMealPlanSchema = z.object({
	description: z.string().max(5000).optional(),
	endDate: z.string().date().optional(),
	meals: z.array(MealSchema).optional(),
	name: z.string().min(1).max(255),
	startDate: z.string().date().optional(),
	status: z.enum(['active', 'archived', 'draft']).optional(),
	targetCalories: z.number().int().positive().optional(),
	targetCarbs: z.number().int().min(0).optional(),
	targetFat: z.number().int().min(0).optional(),
	targetProtein: z.number().int().min(0).optional(),
});

export const UpdateMealPlanSchema = CreateMealPlanSchema.partial();

// ── Supplements ──

export const CreateSupplementSchema = z.object({
	dosage: z.string().max(100).optional(),
	frequency: z.string().max(100).optional(),
	name: z.string().min(1).max(255),
	notes: z.string().max(1000).optional(),
	reminderTime: z.string().max(10).optional(),
});

export const UpdateSupplementSchema = CreateSupplementSchema.partial();

// ── Shared params ──

export const NutritionClientParamSchema = z.object({
	clientId: z.string().min(1),
});
