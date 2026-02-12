import * as schema from '@valor/database/schema';
import { drizzle } from 'drizzle-orm/d1';
import type { MiddlewareHandler } from 'hono';
import type { AppBindings } from '~/types';

export const dbMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
	const db = drizzle(c.env.DB, { schema });
	c.set('db', db);
	await next();
};
