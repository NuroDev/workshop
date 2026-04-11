import { z } from 'zod';

export const checkSchema = z.object({
	amount: z.number().int().positive().optional(),
	customerId: z.string().min(1),
	featureId: z.string().min(1),
});

export const reportSchema = z.object({
	amount: z.number().int().positive().optional(),
	customerId: z.string().min(1),
	featureId: z.string().min(1),
});
