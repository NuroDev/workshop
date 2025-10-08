import { env } from 'cloudflare:test';
import { testClient } from 'hono/testing';
import { describe, expect, it } from 'vitest';

import { app } from '~/fetch';

const client = testClient(app, env);

describe('fetch', () => {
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

		it('should return 404 for unknown route', async () => {
			const response = await app.request('/unknown');

			expect(response.ok).toBe(false);
			expect(response.status).toBe(404);

			const text = await response.text();

			expect(text).toBe('404 Not Found');
		});
	});

	describe('GET /', () => {
		it('should return 200 for the Scalar UI', async () => {
			const response = await client.index.$get();

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toMatch(/text\/html/);

			const html = await response.text();

			expect(html).toMatchSnapshot();
		});
	});

	describe('GET /events', () => {
		it('should return 200 with empty events list when no data exists', async () => {
			await env.DB.exec('DELETE FROM events;');

			const response = await client.events.$get({
				query: {},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json).toMatchObject({
				cursor: null,
				data: [],
				error: null,
			});
		});
	});
});
