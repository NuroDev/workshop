import { Result } from 'better-result';
import { z } from 'zod';

export const UnixTimestampSchema = z.number().int().min(0);

export const StatusSchema = z.enum(['dnd', 'idle', 'offline', 'online']);

export type Status = z.infer<typeof StatusSchema>;

export const READABLE_STATUSES = {
	dnd: 'Do Not Disturb',
	idle: 'Idle',
	offline: 'Offline',
	online: 'Online',
} satisfies Record<Status, string>;

/**
 * Decodes a JSON string. Invalid JSON is reported as a schema issue, so a `safeParse` of
 * a raw frame never throws.
 */
export const JsonStringSchema = z.string().transform((raw, ctx): unknown => {
	const parsed = Result.try((): unknown => JSON.parse(raw));
	if (parsed.isOk()) return parsed.value;

	ctx.issues.push({
		code: 'custom',
		input: raw,
		message: 'Invalid JSON',
	});
	return z.NEVER;
});
