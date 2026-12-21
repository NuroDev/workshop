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

export const GatewayRecordSchema = z.object({
	failures: z.number().int().min(0),
	lastClose: GatewayCloseSchema.nullable(),
	retryAt: UnixTimestampSchema.nullable(),
	session: GatewaySessionSchema.nullable(),
});

export type GatewayRecord = z.infer<typeof GatewayRecordSchema>;
