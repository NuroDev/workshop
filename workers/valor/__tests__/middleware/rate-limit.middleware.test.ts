import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { rateLimit } from '~/middleware/rate-limit.middleware';
import type { Context } from '~/types';

const app = new Hono<Context>().use('/r', rateLimit()).get('/r', (c) => c.text('ok'));

describe('rateLimit middleware', () => {
	it('allows the request when the limiter returns success', async () => {
		vi.spyOn(env.RATE_LIMITER, 'limit').mockResolvedValueOnce({
			success: true,
		});

		const response = await app.request(
			'/r',
			{
				headers: {
					'CF-Connecting-IP': '1.2.3.4',
				},
			},
			env,
		);
		expect(response.status).toBe(200);

		vi.restoreAllMocks();
	});

	it('returns 429 with an error envelope when the limiter denies the request', async () => {
		vi.spyOn(env.RATE_LIMITER, 'limit').mockResolvedValueOnce({
			success: false,
		});

		const response = await app.request(
			'/r',
			{
				headers: {
					'CF-Connecting-IP': '1.2.3.4',
				},
			},
			env,
		);
		expect(response.status).toBe(429);

		const json = await response.json<{
			data: null;
			error: {
				message: string;
			};
		}>();
		expect(json.data).toBeNull();
		expect(json.error.message).toContain('Rate limit');

		vi.restoreAllMocks();
	});

	it('keys on `unknown` when CF-Connecting-IP is missing', async () => {
		const spy = vi.spyOn(env.RATE_LIMITER, 'limit').mockResolvedValueOnce({
			success: true,
		});

		await app.request('/r', {}, env);

		expect(spy).toHaveBeenCalledWith({ key: 'unknown' });
		vi.restoreAllMocks();
	});
});
