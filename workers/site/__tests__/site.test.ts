import { createTestServer } from '@cloudflare/test-server';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

import site from '#/site.config.ts';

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
		expect(html).toContain(`<title>${site.title} ─ engineer</title>`);
		expect(html).toContain(`<link rel="canonical" href="${site.url}/">`);
	});

	it('answers an unknown path with the 404 page', async ({ expect }) => {
		const response = await server.fetch('/missing');
		expect(response.status).toBe(404);

		const html = await response.text();
		expect(html).toContain(`<title>Not found ─ ${site.title}</title>`);
	});

	it('renders a post with its code titles, heading links, emoji labels and external links', async ({
		expect,
	}) => {
		const response = await server.fetch('/posts/hello_world/');
		expect(response.status).toBe(200);

		const html = await response.text();
		expect(html).toContain('data-rehype-pretty-code-title');
		expect(html).toMatch(/<h2 id="(?<id>[^"]+)"><a [^>]*href="#\k<id>"/u);
		expect(html).toMatch(/<span role="img" aria-label="[^"]+">/u);
		expect(html).toMatch(
			/<a href="https:[^"]+" rel="noopener noreferrer" target="_blank">/u,
		);
	});

	it('serves every image of a post as WebP', async ({ expect }) => {
		const response = await server.fetch('/posts/hello_world/');
		const html = await response.text();

		const sources = [...html.matchAll(/<img [^>]*src="(?<src>[^"]+)"/gu)].map(
			(match) => String(match.groups?.src),
		);
		expect(sources).toHaveLength(6);

		const formats = await Promise.all(
			sources.map(async (source) => {
				const image = await server.fetch(source);
				const bytes = await image.arrayBuffer();
				return new TextDecoder().decode(bytes.slice(8, 12));
			}),
		);
		expect(new Set(formats)).toEqual(new Set(['WEBP']));
	});

	it.for([
		{
			path: '/',
		},
		{
			path: '/posts/hello_world/',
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
