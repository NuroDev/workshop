import { z } from 'zod';

export const subscribeSchema = z.object({
	cancelUrl: z.string().url().optional(),
	customerId: z.string().min(1),
	forceCheckout: z.boolean().optional(),
	planId: z.string().min(1),
	successUrl: z.string().url().optional(),
});

export const customerPortalSchema = z.object({
	customerId: z.string().min(1),
	returnUrl: z.string().url(),
});
