import { env } from 'cloudflare:workers';
import { testClient } from 'hono/testing';
import { describe, expect, it } from 'vitest';
import { app } from '~/router';

const client = testClient(app, env);

describe('routes', () => {
	describe('GET /health', () => {
		it('should return 200 for a healthy service', async () => {
			const response = await client.health.$get();

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json).toMatchObject({
				data: null,
				error: null,
			});
		});
	});
});
