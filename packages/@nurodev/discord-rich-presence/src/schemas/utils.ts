import { z } from 'zod';

/**
 * A non-negative integer count of milliseconds since the Unix epoch, as Discord sends it.
 */
export const UnixTimestampSchema = z.number().int().min(0);

/**
 * A Discord presence status code.
 */
export const StatusSchema = z.enum(['dnd', 'idle', 'offline', 'online']);

/**
 * A Discord presence status code.
 */
export type Status = z.infer<typeof StatusSchema>;

/**
 * The human readable label for each {@link Status} code.
 */
export const ReadableStatusEnum = {
	dnd: 'Do Not Disturb',
	idle: 'Idle',
	offline: 'Offline',
	online: 'Online',
} satisfies Record<Status, string>;
