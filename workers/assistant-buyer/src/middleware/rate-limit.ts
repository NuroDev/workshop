import type { MiddlewareHandler } from 'hono';
import type { Context } from '~/types';

export const rateLimit: () => MiddlewareHandler<Context> = () => async (c, next) => {
	const clientIp = c.req.header('CF-Connecting-IP') ?? 'unknown';

	const { success } = await c.env.ADMIN_RL.limit({ key: clientIp });
	if (!success)
		return c.json(
			{
				data: null,
				error: { message: 'Rate limit exceeded. Please try again later.' },
			},
			429,
		);

	await next();
};
