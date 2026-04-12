import { z } from 'zod';

export const CreateHabitSchema = z.object({
	clientId: z.string().min(1),
	daysOfWeek: z.string().max(50).optional(),
	description: z.string().max(1000).optional(),
	name: z.string().min(1).max(255),
});

export const UpdateHabitSchema = z.object({
	daysOfWeek: z.string().max(50).optional(),
	description: z.string().max(1000).optional(),
	isActive: z.boolean().optional(),
	name: z.string().min(1).max(255).optional(),
});

export const HabitIdParamSchema = z.object({
	id: z.string().min(1),
});

export const LogHabitSchema = z.object({
	completed: z.boolean(),
	date: z.string().date(),
});

export const HabitClientParamSchema = z.object({
	clientId: z.string().min(1),
});
