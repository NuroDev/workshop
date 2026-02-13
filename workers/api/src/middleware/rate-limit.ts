import type { MiddlewareHandler } from 'hono';

import type { AppBindings } from '~/types';

/**
 * Rate limiting middleware to prevent abuse.
 *
 * @param c - Context
 * @param next - Next middleware
 *
 * @returns JSON response with 429 status if rate limit exceeded.
 */
export const rateLimit: () => MiddlewareHandler<AppBindings> = () => async (c, next) => {
	const clientIp = c.req.header('CF-Connecting-IP') || 'unknown';

	const { success } = await c.env.RATE_LIMITER.limit({ key: clientIp });
	if (!success)
		return c.json(
			{
				data: null,
				error: {
					message: 'Rate limit exceeded. Please try again later.',
				},
			},
			429,
		);

	await next();
};
