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

function listPostSlugs(html: string): Array<string> {
	return [...html.matchAll(/href="\/posts\/(?<slug>[^"/]+)\/"/gu)].map((match) =>
		String(match.groups?.slug),
	);
}

describe('the site Worker', () => {
	it('serves the home page', async ({ expect }) => {
		const response = await server.fetch('/');
		expect(response.status).toBe(200);

		const html = await response.text();
		expect(html).toContain(`<title>${site.title} ─ engineer</title>`);
		expect(html).toContain(`<link rel="canonical" href="${site.url}/">`);
	});

	it('lists published posts on the home page, newest first', async ({ expect }) => {
		const response = await server.fetch('/');
		const slugs = listPostSlugs(await response.text());

		expect(slugs[0]).toBe('typescript_codegen_101');
		expect(slugs.at(-1)).toBe('new_year_new_home');
		expect(slugs).not.toContain('hello_world');
		expect(slugs).not.toContain('markdown_style_guide');
	});

	it('lists events on the home page, newest first', async ({ expect }) => {
		const response = await server.fetch('/');
		const html = await response.text();

		const joined = html.indexOf('Joined @ Cloudflare');
		expect(joined).toBeGreaterThan(-1);
		expect(html.indexOf('Happy Birthday!')).toBeGreaterThan(joined);
	});

	it('lists archived posts after the others on the posts page', async ({ expect }) => {
		const response = await server.fetch('/posts/');
		const slugs = listPostSlugs(await response.text());

		expect(slugs.slice(-4)).toEqual([
			'new_year_new_home',
			'using_github_as_a_cms',
			'improving_next_config',
			'hello_world',
		]);
		expect(slugs).not.toContain('markdown_style_guide');
	});

	it('serves a draft to anyone who has its link', async ({ expect }) => {
		const response = await server.fetch('/posts/markdown_style_guide/');
		expect(response.status).toBe(200);
	});

	it('shows the UTC day a post was published', async ({ expect }) => {
		const response = await server.fetch('/posts/hello_world/');
		const html = await response.text();
		expect(html).toMatch(
			/<time [^>]*datetime="2021-10-22T00:00:00.000Z"[^>]*>\s*22-10-2021\s*<\/time>/u,
		);
	});

	it('draws an icon in every post, event and social link', async ({ expect }) => {
		const response = await server.fetch('/');
		const html = await response.text();

		const items = html.match(/<li[ >]|aria-label="(?:Bluesky|GitHub|X)"/gu);
		expect(html.match(/<svg/gu)).toHaveLength(Number(items?.length));
	});

	it('redirects a short link', async ({ expect }) => {
		const response = await server.fetch('/github', {
			redirect: 'manual',
		});
		expect(response.status).toBe(307);
		expect(response.headers.get('Location')).toBe('https://github.com/nurodev');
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
		expect(sources).toHaveLength(7);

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
			path: '/posts/',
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
