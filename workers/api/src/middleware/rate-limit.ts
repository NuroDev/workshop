import type { MiddlewareHandler } from 'hono';
import type { AppBindings } from '~/types';

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 120;

const requestCounts = new Map<string, { count: number; resetAt: number }>();

export const rateLimitMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
	const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
	const now = Date.now();

	let entry = requestCounts.get(ip);
	if (!entry || now > entry.resetAt) {
		entry = { count: 0, resetAt: now + WINDOW_MS };
		requestCounts.set(ip, entry);
	}

	entry.count++;

	if (entry.count > MAX_REQUESTS) {
		return c.json({ data: null, error: 'Rate limit exceeded' }, 429);
	}

	c.header('X-RateLimit-Limit', String(MAX_REQUESTS));
	c.header('X-RateLimit-Remaining', String(MAX_REQUESTS - entry.count));
	c.header('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

	await next();
};
