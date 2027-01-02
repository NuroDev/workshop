import { createHash } from 'node:crypto';

import { createTestServer } from '@cloudflare/test-server';
import site from '@nurodev/astro/site';
import { subscribeToPresence } from '@nurodev/durable-discord-presence/client';
import type { Presence } from '@nurodev/durable-discord-presence/client';
import { bindings } from 'cf/config';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

import { listSources, readPolicy } from '#/tests/helpers/policy.ts';
import { SECURITY_HEADERS } from '#/utils/security-headers.ts';

const server = createTestServer({
	workers: [
		{
			projectDir: new URL('../', import.meta.url),
		},
		{
			envOverrides: {
				DISCORD_BOT_TOKEN: bindings.text('placeholder-token'),
				DISCORD_GATEWAY_ENABLED: bindings.text('false'),
			},
			projectDir: new URL('../../discord-presence/', import.meta.url),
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
			/<time [^>]*datetime="2021-10-22T00:00:00.000Z"[^>]*>\s*22 Oct 2021\s*<\/time>/u,
		);
	});

	it('draws an icon in every post, event, idle widget and social link', async ({
		expect,
	}) => {
		const response = await server.fetch('/');
		const html = await response.text();

		const items = html.match(
			/<li[ >]|aria-label="(?:Bluesky|GitHub|X)"|id="music"/gu,
		);
		expect(html.match(/<svg/gu)).toHaveLength(Number(items?.length));
	});

	it('describes a post to link previews', async ({ expect }) => {
		const response = await server.fetch('/posts/hello_world/');
		const html = await response.text();

		expect(html).toContain(
			`property="og:title" content="Hello World ─ ${site.title}"`,
		);
		expect(html).toContain('property="og:type" content="article"');
		expect(html).toContain(
			'property="article:published_time" content="2021-10-22T00:00:00.000Z"',
		);
	});

	it.for([
		{
			image: '/og.png',
			path: '/',
		},
		{
			image: '/og.png',
			path: '/posts/',
		},
		{
			image: '/posts/hello_world/og.png',
			path: '/posts/hello_world/',
		},
	])(
		'gives $path a link preview image of the size that sites expect',
		async ({ image, path }, { expect }) => {
			const page = await server.fetch(path);
			const html = await page.text();
			expect(html).toContain(`property="og:image" content="${site.url}${image}"`);

			const response = await server.fetch(image);
			expect(response.headers.get('Content-Type')).toBe('image/png');

			const header = new DataView(await response.arrayBuffer());
			expect(header.getUint32(16)).toBe(1_200);
			expect(header.getUint32(20)).toBe(630);
		},
	);

	it('feeds every post but drafts, newest first, under links that never change', async ({
		expect,
	}) => {
		const response = await server.fetch('/rss.xml');
		expect(response.status).toBe(200);

		const xml = await response.text();
		const links = [...xml.matchAll(/<guid[^>]*>(?<link>[^<]+)/gu)].map(
			(match) => match.groups?.link,
		);
		expect(links).toHaveLength(12);
		expect(links[0]).toBe(`${site.url}/posts/typescript_codegen_101`);
		expect(links.at(-1)).toBe(`${site.url}/posts/hello_world`);
		expect(xml).not.toContain('markdown_style_guide');
	});

	it('maps pages that all exist, without drafts', async ({ expect }) => {
		const robots = await server.fetch('/robots.txt');
		const robotsText = await robots.text();
		expect(robotsText).toContain(`Sitemap: ${site.url}/sitemap.xml`);

		const response = await server.fetch('/sitemap.xml');
		const xml = await response.text();
		expect(xml).not.toContain('markdown_style_guide');

		const paths = [...xml.matchAll(/<loc>(?<url>[^<]+)/gu)].map(
			(match) => new URL(String(match.groups?.url)).pathname,
		);
		expect(paths).toHaveLength(14);

		const statuses = await Promise.all(
			paths.map(async (path) => {
				const page = await server.fetch(path, {
					redirect: 'manual',
				});
				return page.status;
			}),
		);
		expect(new Set(statuses)).toEqual(new Set([200]));
	});

	it('serves the web manifest', async ({ expect }) => {
		const response = await server.fetch('/site.webmanifest');
		expect(response.headers.get('Content-Type')).toContain(
			'application/manifest+json',
		);

		const manifest = await response.json();
		expect(manifest).toMatchObject({
			short_name: site.title,
			start_url: '/',
		});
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
			const html = await response.text();
			const sources = listSources(readPolicy(response.headers, html), 'script-src');
			expect(sources).toContain("'self'");
			expect(sources).not.toContain("'unsafe-inline'");

			expect(html).toContain('<script');
			const inlineScripts = [
				...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>(?<code>.*?)<\/script>/gsu),
			].map((match) => String(match.groups?.code));
			const hashes = inlineScripts.map(
				(code) =>
					`'sha256-${createHash('sha256').update(code).digest('base64')}'`,
			);
			expect(sources).toEqual(expect.arrayContaining(hashes));
		},
	);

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
		'serves $path with font styles that hold no markup',
		async ({ path }, { expect }) => {
			const response = await server.fetch(path);
			const html = await response.text();

			// Astro writes the font faces, then the variable that names them, without escaping either.
			const styles = /@font-face.*--font-inter:/su.exec(html)?.[0];
			expect(styles).toContain('font-family:Inter');
			expect(styles).not.toContain('<');
		},
	);

	it.for([
		{
			kind: 'a rendered page',
			path: '/',
		},
		{
			kind: 'a static page',
			path: '/posts/',
		},
	])('sends the same security headers with $kind', async ({ path }, { expect }) => {
		const response = await server.fetch(path);

		const sent = Object.keys(SECURITY_HEADERS).map((name) => [
			name,
			response.headers.get(name),
		]);
		expect(Object.fromEntries(sent)).toEqual(SECURITY_HEADERS);
	});

	it('connects a browser to the presence of its owner', async ({ expect }) => {
		const { url } = await server.listen();

		const { promise, resolve } = Promise.withResolvers<Presence | null>();
		const subscription = subscribeToPresence({
			onPresence: resolve,
			url: new URL('/presence', url),
			userId: site.discordUserId,
		});
		const presence = await promise;
		subscription.unsubscribe();

		expect(presence).toBeNull();
	});

	it('has no presence of anyone else', async ({ expect }) => {
		const response = await server.fetch('/presence/1');
		expect(response.status).toBe(404);
	});
});
