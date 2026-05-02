import { createFileRoute } from '@tanstack/react-router';
import { env } from 'cloudflare:workers';

export const Route = createFileRoute('/api/health')({
	server: {
		handlers: {
			GET: () =>
				Response.json({
					gateway: env.AI_GATEWAY_NAME,
					ok: true,
				}),
		},
	},
});
