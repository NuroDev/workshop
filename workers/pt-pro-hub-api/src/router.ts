import { OpenAPIHono } from '@hono/zod-openapi';
import { Scalar } from '@scalar/hono-api-reference';
import { cors } from 'hono/cors';
import { controlPlaneMiddleware } from '~/middleware/control-plane.middleware';
import { tenantMiddleware } from '~/middleware/tenant.middleware';
import { adminRoute } from '~/routes/admin.route';
import {
	createClientRoute,
	deleteClientRoute,
	getClientRoute,
	listClientsRoute,
	updateClientRoute,
} from '~/routes/clients.route';
import { healthRoute } from '~/routes/health.route';
import { settingsRoute } from '~/routes/settings.route';
import type { Context, ErrorResponse } from '~/types';
import { defaultHook } from '~/utils/hono';

export const app = new OpenAPIHono<Context>({ defaultHook })
	// Global middleware
	.use(
		cors({
			allowHeaders: ['Authorization', 'Content-Type', 'X-Tenant-Slug'],
			allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
			origin: '*',
		}),
	)
	.use(controlPlaneMiddleware())

	// Service
	.route('/', healthRoute)

	// Admin (no tenant middleware — uses admin API key)
	.route('/admin', adminRoute)

	// Tenant API v1
	.use('/v1/*', tenantMiddleware())
	.route('/v1', listClientsRoute)
	.route('/v1', getClientRoute)
	.route('/v1', createClientRoute)
	.route('/v1', updateClientRoute)
	.route('/v1', deleteClientRoute)
	.route('/v1', settingsRoute)

	// OpenAPI
	.doc('/spec.json', (c) => ({
		info: {
			title: 'PT Pro Hub API',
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
	.get(
		'/',
		Scalar<Context>({
			pageTitle: 'PT Pro Hub API',
			theme: 'saturn',
			title: 'PT Pro Hub API',
			url: '/spec.json',
		}),
	)

	.notFound((c) =>
		c.json<ErrorResponse>(
			{
				data: null,
				error: { message: 'Not Found' },
			},
			404,
		),
	);
