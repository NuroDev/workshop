import { z } from 'zod';

// ── Platform billing (PT subscribing to our SaaS) ──

export const CreateCheckoutSchema = z.object({
	cancelUrl: z.string().url().optional(),
	plan: z.enum(['starter', 'pro']),
	successUrl: z.string().url().optional(),
});

// ── Stripe Connect (PT billing their clients) ──

export const CreateConnectCheckoutSchema = z.object({
	amount: z.number().int().positive(),
	cancelUrl: z.string().url().optional(),
	clientId: z.string().min(1),
	currency: z.string().length(3).default('gbp'),
	description: z.string().max(255).optional(),
	paymentPlanId: z.string().min(1).optional(),
	successUrl: z.string().url().optional(),
});
