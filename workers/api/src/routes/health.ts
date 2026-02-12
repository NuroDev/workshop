import { createRoute, z } from '@hono/zod-openapi';
import type { AppBindings } from '~/types';

export const healthRoute = createRoute({
	method: 'get',
	path: '/health',
	responses: {
		200: {
			content: {
				'application/json': {
					schema: z.object({
						status: z.string(),
						timestamp: z.string(),
					}),
				},
			},
			description: 'Health check',
		},
	},
	tags: ['System'],
});
