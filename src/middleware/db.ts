import { drizzle } from 'drizzle-orm/d1';
import type { MiddlewareHandler } from 'hono';

import * as schema from '~/db/schema';
import type { Context } from '~/types';

/**
 * Creates a (Drizzle-powered) database client to the Hono context variables
 *
 * @param c - Context
 * @param next - Next middleware
 */
export const db: () => MiddlewareHandler<Context> = () => async (c, next) => {
	const db = drizzle(c.env.DB, { schema });
	c.set('db', db);

	await next();
};
