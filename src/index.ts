import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';

import { BASE_VLR_URL } from '~/constants';

export const app = new OpenAPIHono({
	defaultHook: (result, c) => {
		if (!result.success) {
			const isInvalidRegionParam = result.error.issues.some(({ path }) =>
				path.includes('region'),
			);
			if (isInvalidRegionParam) return c.notFound();

			return c.json({
				data: null,
				error: {
					message: z.prettifyError(result.error),
				},
			});
		}
	},
})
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
} satisfies ExportedHandler<Env>;
