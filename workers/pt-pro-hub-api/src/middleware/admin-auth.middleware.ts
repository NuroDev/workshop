import { createMiddleware } from 'hono/factory';
import type { Context, ErrorResponse } from '~/types';

export function adminAuth() {
	return createMiddleware<Context>(async (c, next) => {
		const authHeader = c.req.header('authorization');
		if (!authHeader?.startsWith('Bearer ')) {
			return c.json<ErrorResponse>(
				{
					data: null,
					error: { message: 'Missing or invalid Authorization header' },
				},
				401,
			);
		}

		const token = authHeader.slice(7);
		if (token !== c.env.ADMIN_API_KEY) {
			return c.json<ErrorResponse>(
				{
					data: null,
					error: { message: 'Invalid token' },
				},
				403,
			);
		}

		await next();
	});
}
