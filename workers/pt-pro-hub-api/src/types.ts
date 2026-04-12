import type * as controlPlaneSchema from '@pt-pro-hub/database/control-plane';
import type * as tenantSchema from '@pt-pro-hub/database/tenant';
import type { Tenant, User } from '@pt-pro-hub/database/types';
import type { DrizzleD1Database } from 'drizzle-orm/d1';

export interface Context {
	Bindings: Env;
	Variables: {
		controlPlaneDb: DrizzleD1Database<typeof controlPlaneSchema>;
		tenant: Tenant;
		tenantDb: DrizzleD1Database<typeof tenantSchema>;
		user?: User;
	};
}

export interface ErrorResponse {
	data: null;
	error: {
		message: string;
	};
}

export interface CursorErrorResponse extends ErrorResponse {
	cursor: null;
}
