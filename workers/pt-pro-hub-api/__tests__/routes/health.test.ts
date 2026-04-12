import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { app } from '~/router';

describe('GET /health', () => {
	it('returns 200 with null data and error', async () => {
		const res = await app.request('/health', {}, env);
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body).toEqual({
			data: null,
			error: null,
		});
	});
});
