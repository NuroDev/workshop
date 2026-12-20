import { z } from 'zod';

import { UnixTimestampSchema } from '#/schemas/utils.ts';

const GatewayCloseSchema = z.object({
	at: UnixTimestampSchema,
	code: z.number().int(),
});

const GatewaySessionSchema = z.object({
	id: z.string(),
	resumeUrl: z.url(),
	sequence: z.number().int(),
});

/**
 * The gateway state a Durable Object keeps across restarts: the session to resume, when
 * the next connect may start, how many connections have ended since the last `READY` or
 * `RESUMED`, which sets the backoff, and the last close the gateway did not start
 * itself.
 */
export const GatewayRecordSchema = z.object({
	failures: z.number().int().min(0),
	lastClose: GatewayCloseSchema.nullable(),
	retryAt: UnixTimestampSchema.nullable(),
	session: GatewaySessionSchema.nullable(),
});

/**
 * The gateway state a Durable Object keeps across restarts.
 */
export type GatewayRecord = z.infer<typeof GatewayRecordSchema>;
