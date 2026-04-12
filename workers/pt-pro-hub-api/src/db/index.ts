import { drizzle } from 'drizzle-orm/d1';
import * as controlPlaneSchema from '~/db/control-plane-schema';

export function getControlPlaneDb(d1: D1Database) {
	return drizzle(d1, { schema: controlPlaneSchema });
}

export { controlPlaneSchema };
