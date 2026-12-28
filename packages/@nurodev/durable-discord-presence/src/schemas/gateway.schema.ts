import * as z from 'zod';

import { UnixMillisecondsSchema } from '#/schemas/utils.schema.ts';

const GatewayCloseSchema = z.object({
	at: UnixMillisecondsSchema,
	code: z.number().int(),
});

const GatewaySessionSchema = z.object({
	id: z.string(),
	resumeUrl: z.url(),
	sequence: z.number().int(),
});

export const GatewayRecordSchema = z.object({
	failures: z.number().int().min(0),
	lastClose: GatewayCloseSchema.nullable(),
	retryAt: UnixMillisecondsSchema.nullable(),
	session: GatewaySessionSchema.nullable(),
});

export type GatewayRecord = z.infer<typeof GatewayRecordSchema>;
