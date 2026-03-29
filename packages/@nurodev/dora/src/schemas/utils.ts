import { z } from 'zod';

export const UnixTimestampSchema = z.number().int().min(0);

export const StatusEnum = z.enum(['dnd', 'idle', 'offline', 'online']);

export type Status = z.infer<typeof StatusEnum>;

export const ReadableStatusEnum = {
	dnd: 'Do Not Disturb',
	idle: 'Idle',
	offline: 'Offline',
	online: 'Online',
} satisfies Record<z.infer<typeof StatusEnum>, string>;
