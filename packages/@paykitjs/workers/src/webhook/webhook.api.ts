import { z } from 'zod';

export const handleWebhookSchema = z.object({
	body: z.string(),
	headers: z.record(z.string(), z.string()),
	providerId: z.string().min(1),
});
