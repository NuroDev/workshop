import { z } from 'zod';

export const upsertCustomerSchema = z.object({
	email: z.string().optional(),
	id: z.string().min(1),
	metadata: z.record(z.string(), z.string()).optional(),
	name: z.string().optional(),
});

export const getCustomerSchema = z.object({
	customerId: z.string().min(1),
});

export const deleteCustomerSchema = z.object({
	customerId: z.string().min(1),
});

export const listCustomersSchema = z.object({
	cursor: z.string().optional(),
	limit: z.number().int().min(1).max(100).optional(),
});
