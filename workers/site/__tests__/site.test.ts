import { createTestServer } from '@cloudflare/test-server';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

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
	it('serves the home page as HTML', async ({ expect }) => {
		const response = await server.fetch('/');
		expect(response.status).toBe(200);
		expect(response.headers.get('Content-Type')).toContain('text/html');

		const html = await response.text();
		expect(html).toContain('<h1>Hello World</h1>');
	});

	it('answers an unknown path with an HTML 404', async ({ expect }) => {
		const response = await server.fetch('/missing');
		expect(response.status).toBe(404);
		// The Worker renders this page. Static assets alone answer with an empty 404.
		expect(response.headers.get('Content-Type')).toContain('text/html');
	});
});
