import { env } from 'cloudflare:test';
import { testClient } from 'hono/testing';
import { describe, expect, it } from 'vitest';
import { app } from '~/router';

const client = testClient(app, env);

describe('router', () => {
	it('GET / returns 200 with "OK"', async () => {
		const res = await client.index.$get();

		expect(res.status).toBe(200);
		expect(await res.text()).toBe('OK');
	});

	it('returns 404 for unknown routes', async () => {
		const res = await app.request('/does-not-exist', {}, env);

		expect(res.status).toBe(404);
	});
});
