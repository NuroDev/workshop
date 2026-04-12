import { z } from 'zod';

export const CreateSessionSchema = z.object({
	clientId: z.string().min(1),
	duration: z.number().int().min(15).max(480),
	location: z.string().max(255).optional(),
	notes: z.string().max(5000).optional(),
	scheduledAt: z.coerce.date(),
	title: z.string().min(1).max(255),
	type: z.enum(['assessment', 'group', 'one_on_one', 'online']).default('one_on_one'),
	workoutId: z.string().min(1).optional(),
});

export const UpdateSessionSchema = z.object({
	cancellationReason: z.string().max(1000).optional(),
	duration: z.number().int().min(15).max(480).optional(),
	location: z.string().max(255).optional(),
	notes: z.string().max(5000).optional(),
	scheduledAt: z.coerce.date().optional(),
	status: z
		.enum([
			'cancelled',
			'completed',
			'confirmed',
			'in_progress',
			'no_show',
			'scheduled',
		])
		.optional(),
	title: z.string().min(1).max(255).optional(),
	trainerNotes: z.string().max(5000).optional(),
	workoutId: z.string().min(1).optional(),
});

export const SessionIdParamSchema = z.object({
	id: z.string().min(1),
});

export const ListSessionsQuerySchema = z.object({
	clientId: z.string().optional(),
	cursor: z.string().optional(),
	from: z.coerce.date().optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	status: z
		.enum([
			'cancelled',
			'completed',
			'confirmed',
			'in_progress',
			'no_show',
			'scheduled',
		])
		.optional(),
	to: z.coerce.date().optional(),
});
