import { describe, expect, test } from 'bun:test';
import { testClient } from 'hono/testing';

import { app } from '~/index';

const client = testClient(app);

describe('API Worker', () => {
	describe('GET /health', () => {
		test('should return 200 when VLR.gg is reachable', async () => {
			const res = await client.health.$get();
			const body = await res.json();

			expect(res.status).toBe(200);
			expect(body).toMatchObject({
				data: null,
				error: null,
			});
		});
	});

	describe('GET /events/completed', () => {
		// TODO(@nurodev): Add tests
	});

	describe('GET /events/upcoming', () => {
		// TODO(@nurodev): Add tests
	});

	describe('GET /matches/live_score', () => {
		// TODO(@nurodev): Add tests
	});

	describe('GET /matches/results', () => {
		// TODO(@nurodev): Add tests
	});

	describe('GET /matches/upcoming', () => {
		// TODO(@nurodev): Add tests
	});

	describe('GET /news', () => {
		// TODO(@nurodev): Add tests
	});

	describe('GET /rankings/:region', () => {
		// TODO(@nurodev): Add tests
	});

	describe('GET /stats/:region', () => {
		// TODO(@nurodev): Add tests
	});
});
