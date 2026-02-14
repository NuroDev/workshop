import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type * as schema from '~/db/schema';

export interface Context {
	Bindings: Env;
	Variables: {
		db: DrizzleD1Database<typeof schema>;
	};
}

export interface ErrorResponse {
	data: null;
	error: {
		message: string;
	};
}

export interface SuccessResponse<T> {
	data: T;
	error: null;
}

export interface PaginatedSuccessResponse<T> extends SuccessResponse<T> {
	cursor: number | null;
}
