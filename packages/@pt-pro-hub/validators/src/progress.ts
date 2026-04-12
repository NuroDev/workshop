import { z } from 'zod';

export const CreateMeasurementSchema = z.object({
	bicepLeft: z.number().int().min(0).optional(),
	bicepRight: z.number().int().min(0).optional(),
	bodyFatPercentage: z.number().int().min(0).max(10000).optional(),
	calfLeft: z.number().int().min(0).optional(),
	calfRight: z.number().int().min(0).optional(),
	chest: z.number().int().min(0).optional(),
	hips: z.number().int().min(0).optional(),
	measuredAt: z.coerce.date(),
	notes: z.string().max(1000).optional(),
	thighLeft: z.number().int().min(0).optional(),
	thighRight: z.number().int().min(0).optional(),
	waist: z.number().int().min(0).optional(),
	weight: z.number().int().min(0).optional(),
});

export const CreateProgressPhotoSchema = z.object({
	angle: z.enum(['back', 'front', 'side_left', 'side_right']).optional(),
	photoUrl: z.string().url(),
	takenAt: z.coerce.date(),
});

export const CreateExerciseLogSchema = z.object({
	exerciseId: z.string().min(1),
	notes: z.string().max(1000).optional(),
	performedAt: z.coerce.date(),
	sessionId: z.string().min(1).optional(),
	sets: z.string().max(5000),
});

export const ProgressClientParamSchema = z.object({
	clientId: z.string().min(1),
});
