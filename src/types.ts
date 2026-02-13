import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type * as schema from '~/db/schema';

export interface AppBindings {
	Bindings: Env;
	Variables: {
		db: DrizzleD1Database<typeof schema>;
	};
}
