import type { MiddlewareHandler } from 'hono';
import { bearerAuth as honoBearerAuth } from 'hono/bearer-auth';

import type { Context } from '~/types';

export const bearerAuth: () => MiddlewareHandler<Context> = () =>
	honoBearerAuth({
		verifyToken: (token, c) => token === c.env.API_TOKEN,
	});
