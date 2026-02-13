import { z } from 'zod';

/** Create a success response schema wrapping data. */
export function createDataSchema<T extends z.ZodType>(dataSchema: T) {
	return z.object({
		data: dataSchema,
		error: z.null().default(null),
	});
}

/** Create a paginated success response schema. */
export function createPaginatedSchema<T extends z.ZodType>(itemSchema: T) {
	return z.object({
		cursor: z.number().nullable(),
		data: z.array(itemSchema),
		error: z.null().default(null),
	});
}

/** Standard error response schema. */
export const ErrorResponse = z.object({
	data: z.null().default(null),
	error: z.string(),
});

/** Build a JSON success response. */
export function success<T>(data: T) {
	return {
		data,
		error: null,
	} as const;
}

/** Build a paginated JSON success response. */
export function paginated<T>(data: Array<T>, cursor: number | null) {
	return {
		cursor,
		data,
		error: null,
	} as const;
}

/** Build a JSON error response. */
export function error(message: string, status = 400) {
	return {
		body: {
			data: null,
			error: message,
		},
		status,
	} as const;
}
