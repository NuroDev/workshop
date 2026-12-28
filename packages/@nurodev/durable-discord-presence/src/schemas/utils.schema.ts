import * as z from 'zod';

export const UnixMillisecondsSchema = z.number().int().min(0);

export const StatusSchema = z.enum(['dnd', 'idle', 'offline', 'online']);

export type Status = z.infer<typeof StatusSchema>;

export const ReadableStatusEnum = {
	dnd: 'Do Not Disturb',
	idle: 'Idle',
	offline: 'Offline',
	online: 'Online',
} satisfies Record<Status, string>;
