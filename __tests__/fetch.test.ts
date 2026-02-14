import { describe, expect, it } from 'vitest';

import { app } from '~/router';

describe('fetch', () => {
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
