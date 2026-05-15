import { OpenAPIHono } from '@hono/zod-openapi';
import { brandRoutes } from '~/routes/brands';
import { healthRoutes } from '~/routes/health';
import { logoRoutes } from '~/routes/logo';

export const app = new OpenAPIHono<{ Bindings: Env }>()
	.route('/', healthRoutes)
	.route('/v1', brandRoutes)
	.route('/v1', logoRoutes)
	.doc('/v1/openapi.json', (c) => ({
		info: {
			description: 'Domain → structured brand profile.',
			title: 'Brandbear API',
			version: '0.0.0',
		},
		openapi: '3.1.0',
		servers: [{ url: new URL(c.req.url).origin }],
	}));
