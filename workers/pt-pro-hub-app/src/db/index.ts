import * as schema from '@pt-pro-hub/database/tenant';
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';

export const db = {
	client: drizzle(env.DB, { schema }),
	schema,
};
