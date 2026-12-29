import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

const server = createTestServer({
	workers: [
		{
			projectDir: new URL('../', import.meta.url),
		},
		{
			projectDir: new URL('../../site-classic/', import.meta.url),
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
const PAGE_PATH = '/posts/hello_world/';

beforeAll(async () => {
	await server.listen();
});

afterAll(async () => {
	await server.close();
});

async function findAsset(extension: string): Promise<string> {
	const page = await server.fetch(PAGE_PATH);
	const html = await page.text();
	const path = html.match(
		new RegExp(String.raw`/_design/classic/[^"')]+\.${extension}`, 'u'),
	)?.[0];
	if (path === undefined) {
		throw new Error(`${PAGE_PATH} names no .${extension} file of its design`);
	}

	return path;
}

describe('the site behind its gateway', () => {
	it('serves the home page, which varies on the cookie', async ({ expect }) => {
		const response = await server.fetch('/');

		expect(response.status).toBe(200);
		expect(response.headers.get('Vary')).toBe('Cookie');
	});

	it('serves a prerendered page exactly as the design does', async ({ expect }) => {
		const response = await server.fetch(PAGE_PATH);
		expect(response.status).toBe(200);
		expect(response.headers.get('Vary')).toBe('Cookie');

		const direct = await server.getWorker('site-classic').fetch(PAGE_PATH);
		const body = await response.bytes();
		const directBody = await direct.bytes();
		expect(body).toEqual(directBody);
	});

	it.for([
		{
			extension: 'js',
			kind: 'a script',
		},
		{
			extension: 'webp',
			kind: 'an image',
		},
		{
			extension: 'woff2',
			kind: 'a font',
		},
	])(
		'serves $kind of a page exactly as the design does, to cache for good',
		async ({ extension }, { expect }) => {
			const path = await findAsset(extension);

			const response = await server.fetch(path);
			expect(response.status).toBe(200);
			expect(response.headers.get('Cache-Control')).toBe(
				'public, max-age=31536000, immutable',
			);
			expect(response.headers.get('Vary') ?? '').not.toContain('Cookie');

			const direct = await server.getWorker('site-classic').fetch(path);
			const body = await response.bytes();
			const directBody = await direct.bytes();
			expect(body).toEqual(directBody);
		},
	);

	it('passes a redirect of the design on to the browser', async ({ expect }) => {
		const response = await server.fetch('/github', {
			redirect: 'manual',
		});

		expect(response.status).toBe(307);
		expect(response.headers.get('Location')).toBe('https://github.com/nurodev');
	});

	it('opens a WebSocket to the design', async ({ expect }) => {
		const { url } = await server.listen();
		const { DISCORD_USER_IDS: userId } = await server
			.getWorker('discord-presence')
			.getEnv<Record<'DISCORD_USER_IDS', string>>();

		const { promise, reject, resolve } = Promise.withResolvers<Event>();
		const socket = new WebSocket(new URL(`/presence/${userId}`, url).href);
		socket.addEventListener('open', resolve);
		socket.addEventListener('error', reject);
		const opened = await promise;
		socket.close();

		expect(opened.type).toBe('open');
	});

	it('remembers a switch to a registered design', async ({ expect }) => {
		const response = await server.fetch('/design/classic', {
			redirect: 'manual',
		});

		expect(response.status).toBe(303);
		expect(response.headers.get('Location')).toBe('/');
		expect(response.headers.get('Set-Cookie')).toMatch(/^design=classic;/u);
	});

	it('has no design under a name that is not registered', async ({ expect }) => {
		const response = await server.fetch('/design/nope', {
			redirect: 'manual',
		});

		expect(response.status).toBe(404);
	});
});
