import { drizzle } from 'drizzle-orm/d1';
import type { MiddlewareHandler } from 'hono';

import * as schema from '~/db/schema';
import type { AppBindings } from '~/types';

/**
 * Rate limiting middleware to access the D1 database.
 *
 * @param c - Context
 * @param next - Next middleware
 */
export const db: () => MiddlewareHandler<AppBindings> = () => async (c, next) => {
	const db = drizzle(c.env.DB, { schema });
	c.set('db', db);

	await next();
};
