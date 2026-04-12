import { z } from 'zod';

export const CreateClientSchema = z.object({
	dateOfBirth: z.string().date().optional(),
	email: z.string().email().optional(),
	emergencyContactName: z.string().max(255).optional(),
	emergencyContactPhone: z.string().max(50).optional(),
	firstName: z.string().min(1).max(255),
	gender: z.enum(['female', 'male', 'other', 'prefer_not_to_say']).optional(),
	lastName: z.string().min(1).max(255),
	notes: z.string().max(5000).optional(),
	phone: z.string().max(50).optional(),
});

export const UpdateClientSchema = CreateClientSchema.partial().extend({
	status: z.enum(['active', 'inactive', 'archived']).optional(),
});

export const ClientIdParamSchema = z.object({
	id: z.string().min(1),
});

export const ListClientsQuerySchema = z.object({
	cursor: z.string().optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	status: z.enum(['active', 'inactive', 'archived']).optional(),
});
