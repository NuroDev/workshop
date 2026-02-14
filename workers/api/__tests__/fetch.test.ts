import { env } from 'cloudflare:test';
import { testClient } from 'hono/testing';
import { describe, expect, it } from 'vitest';

import { app } from '~/router';

const client = testClient(app, env);

describe('fetch', () => {
	describe('GET /health', () => {
		it('should return 200 for a healthy service', async () => {
			const response = await client.api.health.$get();

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json).toMatchObject({
				data: null,
				error: null,
			});
		});

		it('should return 404 for unknown route', async () => {
			const response = await app.request('/unknown');

			expect(response.ok).toBe(false);
			expect(response.status).toBe(404);

			const json = await response.json();

			expect(json).toMatchObject({
				data: null,
				error: {
					message: 'Not Found',
				},
			});
		});
	});
});
