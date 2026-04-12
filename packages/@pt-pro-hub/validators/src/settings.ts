import { z } from 'zod';

export const UpdateSettingsSchema = z.object({
	brandName: z.string().max(255).optional(),
	cancellationPolicy: z.string().max(5000).optional(),
	currency: z.string().length(3).optional(),
	primaryColor: z
		.string()
		.regex(/^#[0-9a-fA-F]{6}$/)
		.optional(),
	secondaryColor: z
		.string()
		.regex(/^#[0-9a-fA-F]{6}$/)
		.optional(),
	sessionDuration: z.number().int().min(15).max(480).optional(),
	timezone: z.string().max(100).optional(),
});
