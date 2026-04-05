import 'reflect-metadata';
import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import handler from '@tanstack/react-start/server-entry';
import { WorkerEntrypoint } from 'cloudflare:workers';
import { z } from 'zod';

const app = new OpenAPIHono()
	.basePath('/api/v1/')
	.openapi(
		createRoute({
			method: 'get',
			path: '/',
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.null(),
							}),
						},
					},
					description: 'Successful Response',
				},
			},
		}),
		(c) =>
			c.json(
				{
					data: null,
					error: null,
				},
				200,
			),
	)
	.doc('/spec.json', (c) => ({
		info: {
			title: 'App Worker | Example Project',
			version: '1.0.0',
		},
		openapi: '3.2.0',
		security: [],
		servers: [
			{
				url: new URL(c.req.url).origin,
			},
		],
	}));

export class ApiWorker extends WorkerEntrypoint {
	async fetch(request: Request): Promise<Response> {
		return await app.fetch(request);
	}
}

export default {
	fetch: (request) => handler.fetch(request),
} satisfies ExportedHandler<Env>;
