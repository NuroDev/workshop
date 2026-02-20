import type { MiddlewareHandler } from 'hono';
import { bearerAuth as honoBearerAuth } from 'hono/bearer-auth';

import type { Context } from '~/types';

/**
 * Bearer token authentication middleware.
 *
 * Validates the `Authorization: Bearer <token>` header against
 * the `API_TOKEN` secret binding.
 */
export const bearerAuth: () => MiddlewareHandler<Context> = () =>
	honoBearerAuth({
		verifyToken: (token, c) => token === c.env.API_TOKEN,
	});
