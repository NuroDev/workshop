import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { bearerAuth } from '~/middleware/bearer-auth.middleware';
import type { Context } from '~/types';

const app = new Hono<Context>()
	.use('/protected', bearerAuth())
	.get('/protected', (c) => c.text('ok'));

describe('bearerAuth middleware', () => {
	it('returns 401 when no `Authorization` header is present', async () => {
		const response = await app.request('/protected', {}, env);
		expect(response.status).toBe(401);
	});

	it('returns 400 when `Authorization` is not `Bearer`', async () => {
		const response = await app.request(
			'/protected',
			{
				headers: {
					Authorization: 'Basic abc',
				},
			},
			env,
		);
		expect(response.status).toBe(400);
	});

	it('returns 401 when the bearer token is invalid', async () => {
		const response = await app.request(
			'/protected',
			{
				headers: {
					Authorization: 'Bearer wrong',
				},
			},
			env,
		);
		expect(response.status).toBe(401);
	});

	it('allows the request when the bearer token matches `env.API_TOKEN`', async () => {
		const response = await app.request(
			'/protected',
			{
				headers: {
					Authorization: `Bearer ${env.API_TOKEN}`,
				},
			},
			env,
		);
		expect(response.status).toBe(200);
		expect(await response.text()).toBe('ok');
	});
});
