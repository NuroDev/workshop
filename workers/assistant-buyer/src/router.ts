import { OpenAPIHono } from '@hono/zod-openapi';
import { adminRoute } from '~/routes/admin.route';
import { attemptsRoute } from '~/routes/attempts.route';
import { healthRoute } from '~/routes/health.route';
import { productsRoute } from '~/routes/products.route';
import { profileOpsRoute } from '~/routes/profile-ops.route';
import { profileSecretsRoute } from '~/routes/profile-secrets.route';
import { profilesRoute } from '~/routes/profiles.route';
import type { Context, ErrorResponse } from '~/types';
import { defaultHook } from '~/utils/hono';

export const app = new OpenAPIHono<Context>({ defaultHook })
	.route('/', healthRoute)
	.route('/', productsRoute)
	.route('/', profilesRoute)
	.route('/', profileOpsRoute)
	.route('/', profileSecretsRoute)
	.route('/', attemptsRoute)
	.route('/', adminRoute)

	.doc('/spec.json', (c) => ({
		info: {
			title: 'assistant-buyer',
			version: '1.0.0',
		},
		openapi: '3.1.0',
		security: [],
		servers: [
			{
				url: new URL(c.req.url).origin,
			},
		],
	}))

	.notFound((c) =>
		c.json<ErrorResponse>(
			{
				data: null,
				error: { message: 'Not Found' },
			},
			404,
		),
	);
