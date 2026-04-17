import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { accessAuth } from '~/middleware/access';
import type { Context } from '~/types';
import { ADMIN_HTML } from '~/ui/admin';
import { defaultHook } from '~/utils/hono';

const getAdminRoute = createRoute({
	description: 'Admin UI',
	method: 'get',
	middleware: [accessAuth()],
	path: '/admin',
	responses: {
		200: {
			content: { 'text/html': { schema: z.string() } },
			description: 'HTML admin page',
		},
	},
	tags: [RouteTag.ADMIN],
});

export const adminRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	getAdminRoute,
	(c) => c.html(ADMIN_HTML),
);
