import { createMiddleware } from 'hono/factory';
import { getControlPlaneDb } from '~/db';
import type { Context } from '~/types';

export function controlPlaneMiddleware() {
	return createMiddleware<Context>(async (c, next) => {
		c.set('controlPlaneDb', getControlPlaneDb(c.env.CONTROL_PLANE_DB));
		await next();
	});
}
