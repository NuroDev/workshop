import type { Handler } from 'hono';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { CacheTTL } from '~/constants';
import { cacheByMatchStatus, cacheByStatusQuery } from '~/middleware/cache.middleware';
import type { Context } from '~/types';

describe('cacheByStatusQuery', () => {
	const app = new Hono<Context>()
		.use('/m', cacheByStatusQuery())
		.get('/m', (c) => c.json({ data: [] }));

	it('sets `no-store` for live matches (default when no status query)', async () => {
		const response = await app.request('/m');
		expect(response.headers.get('Cache-Control')).toBe(
			'no-store, no-cache, must-revalidate',
		);
	});

	it('sets upcoming TTL when `status=upcoming`', async () => {
		const response = await app.request('/m?status=upcoming');
		expect(response.headers.get('Cache-Control')).toContain(
			`max-age=${CacheTTL.UPCOMING}`,
		);
		expect(response.headers.get('Cache-Control')).toContain(
			`stale-while-revalidate=${CacheTTL.UPCOMING_SWR}`,
		);
	});

	it('sets completed TTL when `status=completed`', async () => {
		const response = await app.request('/m?status=completed');
		expect(response.headers.get('Cache-Control')).toContain(
			`max-age=${CacheTTL.COMPLETED}`,
		);
	});

	it('sets `Vary: Accept-Encoding` header', async () => {
		const response = await app.request('/m?status=completed');
		expect(response.headers.get('Vary')).toBe('Accept-Encoding');
	});

	it('does not set headers when the response is not ok', async () => {
		const errApp = new Hono<Context>()
			.use('/m', cacheByStatusQuery())
			.get('/m', (c) => c.json({ error: 'boom' }, 500));

		const response = await errApp.request('/m');
		expect(response.headers.get('Cache-Control')).toBeNull();
	});
});

describe('cacheByMatchStatus', () => {
	function createApp(handler: Handler<Context, '/m/:id'>) {
		return new Hono<Context>()
			.use('/m/:id', cacheByMatchStatus())
			.get('/m/:id', handler);
	}

	it('sets short TTL for 404 responses', async () => {
		const response = await createApp((c) =>
			c.json(
				{
					data: null,
					error: {
						message: 'not found',
					},
				},
				404,
			),
		).request('/m/999');

		expect(response.status).toBe(404);
		expect(response.headers.get('Cache-Control')).toContain(
			`max-age=${CacheTTL.NOT_FOUND}`,
		);
	});

	it('reads match status from response body for cache selection', async () => {
		const response = await createApp((c) =>
			c.json({
				data: {
					status: 'completed',
				},
			}),
		).request('/m/1');
		expect(response.headers.get('Cache-Control')).toContain(
			`max-age=${CacheTTL.COMPLETED}`,
		);
	});

	it('defaults to `no-cache` for live matches', async () => {
		const response = await createApp((c) =>
			c.json({
				data: {
					status: 'live',
				},
			}),
		).request('/m/1');
		expect(response.headers.get('Cache-Control')).toBe(
			'no-store, no-cache, must-revalidate',
		);
	});

	it('falls back to live when the response body is not parseable', async () => {
		const response = await createApp((c) => c.text('plain text')).request('/m/1');
		expect(response.headers.get('Cache-Control')).toBe(
			'no-store, no-cache, must-revalidate',
		);
	});
});
