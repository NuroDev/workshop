import { env } from 'cloudflare:test';
import { testClient } from 'hono/testing';
import { describe, expect, it } from 'vitest';

import { app } from '~/router';

const client = testClient(app, env);

describe('routes', () => {
	describe('GET /matches', () => {
		it('should return 200 with empty data when no matches exist', async () => {
			const response = await client.matches.$get({
				query: {},
			});

			expect(response.ok).toBe(true);
			expect(response.status).toBe(200);

			const json = await response.json();

			expect(json).toMatchObject({
				data: [],
				error: null,
			});
		});

		it.todo('should return paginated matches');

		it.todo('should include cursor when more results exist');

		it.todo('should return 400 for invalid query params');
	});
});
