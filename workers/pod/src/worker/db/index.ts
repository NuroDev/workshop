import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '~/worker/db/schema';

export const db = {
	client: drizzle(env.DB, { schema }),
	schema,
};
