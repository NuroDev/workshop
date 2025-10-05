import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';

import { BASE_VLR_URL } from '~/constants';
import { controller } from '~/cron';
import { EventSchema, EventStatusEnum } from '~/schemas';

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
					cursor: z.string().nullish(),
					limit: z.coerce.number().int().positive().max(100).default(20),
					status: EventStatusEnum.optional(),
				}),
			},
			responses: {
				200: {
					content: {
						'application/json': {
							schema: z.object({
								cursor: z.string().nullish(),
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
			const { status, cursor, limit } = c.req.valid('query');

			const prefixSegments = ['events'];
			if (status) prefixSegments.push(status);
			const prefix = prefixSegments.join('/');

			const {
				// @ts-expect-error KV list types restrict the `cursor` property behind a union.
				cursor: nextCursor = null,
				keys,
			} = await c.env.KV.list({
				cursor,
				limit,
				prefix,
			});
			if (!keys.length)
				return c.json({
					cursor: nextCursor,
					data: [],
					error: null,
				});

			const dataMap = await c.env.KV.get<Array<z.infer<typeof EventSchema>>>(
				keys.map((k) => k.name),
				'json',
			);
			const data = Array.from(dataMap.values())
				.filter((v) => v !== null)
				.flat();

			return c.json({
				cursor: nextCursor,
				data,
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
