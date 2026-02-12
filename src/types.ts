import type * as schema from '@valor/database/schema';
import type { DrizzleD1Database } from 'drizzle-orm/d1';

export interface Env {
	DB: D1Database;
	SCRAPE_EVENTS: Workflow;
	SCRAPE_MATCH_DETAIL: Workflow;
	SCRAPE_MATCH_LIST: Workflow;
	SCRAPE_NEWS: Workflow;
}

export interface AppBindings {
	Bindings: Env;
	Variables: {
		db: DrizzleD1Database<typeof schema>;
	};
}
