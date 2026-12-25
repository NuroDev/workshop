import { createTestServer } from '@cloudflare/test-server';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

import { SITE_TITLE, SITE_URL } from '#/constants.ts';

const server = createTestServer({
	workers: [
		{
			projectDir: new URL('../', import.meta.url),
		},
	],
});

beforeAll(async () => {
	await server.listen();
});

afterAll(async () => {
	await server.close();
});

describe('the site Worker', () => {
	it('serves the home page', async ({ expect }) => {
		const response = await server.fetch('/');
		expect(response.status).toBe(200);

		const html = await response.text();
		expect(html).toContain(`<title>${SITE_TITLE} ─ engineer</title>`);
		expect(html).toContain(`<link rel="canonical" href="${SITE_URL}/">`);
	});

	it('answers an unknown path with the 404 page', async ({ expect }) => {
		const response = await server.fetch('/missing');
		expect(response.status).toBe(404);

		const html = await response.text();
		expect(html).toContain('Page not found');
	});

	it.for([
		{
			path: '/',
		},
		{
			path: '/missing',
		},
	])(
		'serves $path under a policy that its scripts obey',
		async ({ path }, { expect }) => {
			const response = await server.fetch(path);
			expect(response.headers.get('Content-Security-Policy')).toContain(
				"script-src 'self'",
			);

			const html = await response.text();
			expect(html).toContain('<script');
			expect(html).not.toMatch(/<script(?![^>]*\ssrc=)/u);
		},
	);
});
