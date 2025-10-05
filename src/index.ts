import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';

import { BASE_VLR_URL } from '~/constants';
import { controller } from '~/cron';
import { EventSchema, EventStatusEnum } from '~/schemas';
import { chunkify } from '~/utils/chunk';

export const app = new OpenAPIHono<{ Bindings: Env }>()
	// GET /health
	.openapi(
		createRoute({
			method: 'get',
			path: '/health',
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
				503: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.null(),
								error: z.object({
									message: z.string(),
								}),
							}),
						},
					},
					description: 'Service Unavailable',
				},
			},
		}),
		async (c) => {
			const healthUrl = new URL('/', BASE_VLR_URL);
			const response = await fetch(healthUrl);
			if (!response.ok)
				return c.json(
					{
						data: null,
						error: {
							message: 'VLR.gg is unreachable',
						},
					},
					503,
				);

			return c.json(
				{
					data: null,
					error: null,
				},
				200,
			);
		},
	)

	// GET /events
	.openapi(
		createRoute({
			method: 'get',
			path: '/events',
			request: {
				query: z.object({
					status: EventStatusEnum.optional(),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								data: z.array(EventSchema),
								error: z.null(),
							}),
						},
					},
					description: 'All upcoming & completed events',
				},
			},
		}),
		async (c) => {
			const prefixSegments = ['events'];

			const { status } = c.req.valid('query');
			if (status) prefixSegments.push(status);

			// TODO(@nurodev): This query logic is very hacky and needs improving
			const { keys } = await c.env.KV.list({ prefix: prefixSegments.join('/') });
			const keyChunks = chunkify(keys, 100);

			const events = new Array<z.infer<typeof EventSchema>>();
			const eventsMaps = await Promise.all(
				keyChunks.map((k) =>
					c.env.KV.get<z.infer<typeof EventSchema>>(
						k.map((k) => k.name),
						'json',
					),
				),
			);
			for (const map of eventsMaps) {
				for (const [, event] of map) {
					if (!event) continue;
					events.push(event);
				}
			}

			return c.json({
				data: events,
				error: null,
			});
		},
	)

	.doc('/spec.json', (c) => ({
		info: {
			description: 'Unofficial VLR.gg API',
			title: 'VLR.gg API',
			version: '1.0.0',
		},
		openapi: '3.0.0',
		servers: [
			{
				url: new URL(c.req.url).origin,
			},
		],
		security: [],
	}))

	.get(
		'/',
		Scalar<{ Bindings: Env }>((c) => ({
			pageTitle: 'VLR.gg API',
			showToolbar: c.env.ENVIRONMENT === 'production' ? 'never' : undefined,
			theme: 'saturn',
			title: 'VLR.gg API',
			url: '/spec.json',
		})),
	);

export default {
	fetch: app.fetch,
	scheduled: controller.scheduled,
} satisfies ExportedHandler<Env>;
