import { z } from '@hono/zod-openapi';

export const EventsPageSchema = z
	.number()
	.int()
	.positive()
	.max(100)
	.default(1)
	.optional()
	.openapi('', {
		description: 'Page number for pagination (only applies to completed events)',
	});

export const EventsStatusEnum = z.enum(['upcoming', 'completed']);

export const MatchTypeEnum = z.enum(['live_score', 'results', 'upcoming']);
