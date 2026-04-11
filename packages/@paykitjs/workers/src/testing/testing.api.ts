import { z } from 'zod';

export const getTestClockSchema = z.object({
	customerId: z.string().min(1),
});

export const advanceTestClockSchema = z.object({
	customerId: z.string().min(1),
	frozenTime: z.string().datetime(),
});
