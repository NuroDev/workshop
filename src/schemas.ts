import { z } from 'zod';

export const ErrorResponseSchema = z.object({
	data: z.null(),
	error: z.object({
		message: z.string(),
	}),
});

export const CursorErrorResponseSchema = ErrorResponseSchema.extend({
	cursor: z.null(),
});
