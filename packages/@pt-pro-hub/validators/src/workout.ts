import { z } from 'zod';

const WorkoutExerciseSchema = z.object({
	duration: z.number().int().positive().optional(),
	exerciseId: z.string().min(1),
	notes: z.string().max(1000).optional(),
	reps: z.string().max(50).optional(),
	restAfter: z.number().int().min(0).optional(),
	rpe: z.number().int().min(1).max(10).optional(),
	sets: z.number().int().positive().optional(),
	sortOrder: z.number().int().min(0),
	tempo: z.string().max(20).optional(),
	weight: z.string().max(50).optional(),
});

const WorkoutSectionSchema = z.object({
	exercises: z.array(WorkoutExerciseSchema).min(1),
	name: z.string().min(1).max(255),
	restBetweenRounds: z.number().int().min(0).optional(),
	rounds: z.number().int().positive().optional(),
	sortOrder: z.number().int().min(0),
	type: z.enum(['amrap', 'circuit', 'emom', 'normal', 'superset']).default('normal'),
});

export const CreateWorkoutSchema = z.object({
	description: z.string().max(5000).optional(),
	difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
	estimatedDuration: z.number().int().positive().optional(),
	isTemplate: z.boolean().optional(),
	name: z.string().min(1).max(255),
	sections: z.array(WorkoutSectionSchema).optional(),
	type: z
		.enum(['cardio', 'circuit', 'custom', 'flexibility', 'hiit', 'strength'])
		.optional(),
});

export const UpdateWorkoutSchema = CreateWorkoutSchema.partial();

export const WorkoutIdParamSchema = z.object({
	id: z.string().min(1),
});

export const ListWorkoutsQuerySchema = z.object({
	cursor: z.string().optional(),
	isTemplate: z.coerce.boolean().optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	type: z
		.enum(['cardio', 'circuit', 'custom', 'flexibility', 'hiit', 'strength'])
		.optional(),
});
