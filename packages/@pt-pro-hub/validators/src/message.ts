import { z } from 'zod';

export const CreateConversationSchema = z.object({
	name: z.string().max(255).optional(),
	participantIds: z.array(z.string().min(1)).min(1),
	type: z.enum(['direct', 'group']).default('direct'),
});

export const SendMessageSchema = z.object({
	content: z.string().min(1).max(10000),
});

export const ConversationIdParamSchema = z.object({
	id: z.string().min(1),
});
