import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';

import { BASE_VLR_URL } from '~/constants';
import { EventSchema } from '~/schemas';
import { CronController } from '~/utils/cron-controller';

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
			const { keys } = await c.env.KV.list({ prefix: 'events/' });
			const eventsMap = await c.env.KV.get<z.infer<typeof EventSchema>>(
				keys.map((k) => k.name),
				'json',
			);
			const events = Array.from(eventsMap.values()).filter((e) => e !== null);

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

const controller = new CronController()
	.cron('0 * * * *', () => {
		console.log('Running hourly tasks...');
	})
	.cron('* * * * *', () => {
		console.log('Running tasks every minute...');
	});

export default {
	fetch: app.fetch,
	scheduled: controller.scheduled,
} satisfies ExportedHandler<Env>;
