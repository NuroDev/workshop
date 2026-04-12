import { z } from 'zod';

export const CreatePaymentPlanSchema = z.object({
	amount: z.number().int().positive(),
	clientId: z.string().min(1),
	currency: z.string().length(3).default('gbp'),
	endsAt: z.coerce.date().optional(),
	name: z.string().min(1).max(255),
	sessionsIncluded: z.number().int().positive().optional(),
	startsAt: z.coerce.date().optional(),
	type: z.enum(['one_off', 'package', 'recurring']),
});

export const UpdatePaymentPlanSchema = z.object({
	name: z.string().min(1).max(255).optional(),
	sessionsRemaining: z.number().int().min(0).optional(),
	status: z.enum(['active', 'cancelled', 'completed', 'past_due']).optional(),
});

export const PaymentPlanIdParamSchema = z.object({
	id: z.string().min(1),
});

export const CreateInvoiceSchema = z.object({
	amount: z.number().int().positive(),
	clientId: z.string().min(1),
	currency: z.string().length(3).default('gbp'),
	dueAt: z.coerce.date().optional(),
	paymentPlanId: z.string().min(1).optional(),
});

export const UpdateInvoiceSchema = z.object({
	status: z.enum(['cancelled', 'draft', 'overdue', 'paid', 'sent']).optional(),
});
