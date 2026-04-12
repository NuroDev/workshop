import { z } from 'zod';

export const CreateExerciseSchema = z.object({
	category: z.enum([
		'band',
		'barbell',
		'bodyweight',
		'cable',
		'cardio',
		'dumbbell',
		'flexibility',
		'kettlebell',
		'machine',
		'olympic',
		'other',
		'plyometric',
		'strength',
	]),
	description: z.string().max(5000).optional(),
	difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
	equipment: z.string().max(255).optional(),
	instructions: z.string().max(10000).optional(),
	name: z.string().min(1).max(255),
	primaryMuscleGroup: z
		.enum([
			'abs',
			'back',
			'biceps',
			'calves',
			'chest',
			'forearms',
			'full_body',
			'glutes',
			'hamstrings',
			'hip_flexors',
			'lats',
			'obliques',
			'other',
			'quadriceps',
			'shoulders',
			'traps',
			'triceps',
		])
		.optional(),
	secondaryMuscleGroups: z.string().max(1000).optional(),
	videoType: z.enum(['upload', 'youtube', 'vimeo']).optional(),
	videoUrl: z.string().url().optional(),
});

export const UpdateExerciseSchema = CreateExerciseSchema.partial();

export const ExerciseIdParamSchema = z.object({
	id: z.string().min(1),
});

export const ListExercisesQuerySchema = z.object({
	category: z
		.enum([
			'band',
			'barbell',
			'bodyweight',
			'cable',
			'cardio',
			'dumbbell',
			'flexibility',
			'kettlebell',
			'machine',
			'olympic',
			'other',
			'plyometric',
			'strength',
		])
		.optional(),
	cursor: z.string().optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	muscleGroup: z
		.enum([
			'abs',
			'back',
			'biceps',
			'calves',
			'chest',
			'forearms',
			'full_body',
			'glutes',
			'hamstrings',
			'hip_flexors',
			'lats',
			'obliques',
			'other',
			'quadriceps',
			'shoulders',
			'traps',
			'triceps',
		])
		.optional(),
	search: z.string().max(255).optional(),
});
