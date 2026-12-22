import { env } from 'cloudflare:workers';
import { testClient } from 'hono/testing';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { app } from '#/router.ts';
import { server } from '#/tests/mocks/server.ts';

const INDEX_URL = 'https://pkgs.tailscale.com/stable/';
const SPK_URL = 'https://pkgs.tailscale.com/stable/:filename';

/** The origin `testClient` issues its requests against. */
const ORIGIN = 'http://localhost';

/** md5 of the body every mocked SPK download returns. */
const SPK_BODY = 'hello';
const SPK_MD5 = '5d41402abc4b2a76b9719d911017c592';

const client = testClient(app, env);

/**
 * Mirrors the shape of `https://pkgs.tailscale.com/stable/?mode=json` with
 * only the architectures a test needs. `version` keeps each test's filenames
 * distinct, since a computed digest stays cached by filename for the lifetime
 * of the Worker.
 */
function indexResponse(options: {
	archs: Record<string, string>;
	version: string;
}): Response {
	const spks = Object.fromEntries(
		Object.entries(options.archs).map(([dsm, arch]) => [
			dsm,
			{
				[arch]: `tailscale-${arch}-${options.version}-700104007-${dsm}.spk`,
			},
		]),
	);

	return HttpResponse.json({
		SPKs: spks,
		SPKsVersion: options.version,
	});
}

function useIndex(options: { archs: Record<string, string>; version: string }): void {
	server.use(
		http.get(INDEX_URL, () => indexResponse(options)),
		http.get(SPK_URL, () => new HttpResponse(SPK_BODY)),
	);
}

describe('catalog', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('serves the DSM 7 package for the requesting platform', async () => {
		useIndex({ archs: { dsm7: 'x86_64' }, version: '1.104.7' });

		const response = await client.index.$get({
			query: {
				arch: 'apollolake',
				build: '72806',
				major: '7',
			},
		});
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toMatchObject({
			packages: [
				{
					dname: 'Tailscale',
					link: `${INDEX_URL}tailscale-x86_64-1.104.7-700104007-dsm7.spk`,
					md5: SPK_MD5,
					package: 'Tailscale',
					qinst: true,
					size: SPK_BODY.length,
					thumbnail: [`${ORIGIN}/tailscale/icon.svg`],
					version: '1.104.7-700104007',
				},
			],
		});
	});

	it('falls back to the DSM major implied by the firmware build', async () => {
		useIndex({ archs: { dsm6: 'armv8' }, version: '1.104.6' });

		const response = await client.index.$get({
			query: {
				arch: 'rtd1296',
				build: '25556',
			},
		});
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toMatchObject({
			packages: [
				{
					link: expect.stringContaining('-dsm6.spk'),
				},
			],
		});
	});

	it('reads parameters from a form POST', async () => {
		useIndex({ archs: { dsm7: 'x86_64' }, version: '1.104.5' });

		const response = await client.index.$post({
			form: {
				arch: 'braswell',
				build: '72806',
				major: '7',
			},
		});
		expect(response.status).toBe(200);

		const body = await response.json();
		expect(body).toMatchObject({
			packages: [
				{
					link: expect.stringContaining('tailscale-x86_64-1.104.5-'),
				},
			],
		});
	});

	/**
	 * The typed client only builds requests the routes accept, so these tests send
	 * Package Center's wire format directly: a urlencoded form body, and query
	 * parameters this registry has no schema for.
	 */
	it('ignores the parameters it has no use for, and an unreadable major', async () => {
		useIndex({ archs: { dsm7: 'x86_64' }, version: '1.104.1' });

		const response = await app.fetch(
			new Request(
				`${ORIGIN}/?language=enu&timezone=Europe%2FLondon&unique=synology_apollolake_920%2B&arch=apollolake&major=&minor=2&build=72806&package_update_channel=stable`,
			),
			env,
		);
		expect(response.status).toBe(200);

		const text = await response.text();
		expect(text).toContain('-dsm7.spk');
	});

	it('reads a urlencoded form body', async () => {
		useIndex({ archs: { dsm7: 'x86_64' }, version: '1.104.0' });

		const response = await app.fetch(
			new Request(`${ORIGIN}/`, {
				body: 'arch=geminilake&major=7&build=72806&language=enu',
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				method: 'POST',
			}),
			env,
		);
		expect(response.status).toBe(200);

		const text = await response.text();
		expect(text).toContain('tailscale-x86_64-1.104.0-');
	});

	it('serves an empty catalog for a platform Tailscale does not build for', async () => {
		useIndex({ archs: { dsm7: 'x86_64' }, version: '1.104.4' });

		const response = await client.index.$get({
			query: {
				arch: 'qoriq',
				build: '72806',
				major: '7',
			},
		});
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			packages: [],
		});
	});

	it('serves an empty catalog when the DSM major has no package', async () => {
		useIndex({ archs: { dsm7: 'x86_64' }, version: '1.104.3' });

		const response = await client.index.$get({
			query: {
				arch: 'apollolake',
				build: '4458',
				major: '5',
			},
		});
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			packages: [],
		});
	});

	it('rejects a request without a usable arch', async () => {
		const blank = await client.index.$get({ query: { arch: '' } });
		expect(blank.status).toBe(400);

		const whitespace = await client.index.$get({ query: { arch: '   ' } });
		expect(whitespace.status).toBe(400);

		const missing = await app.fetch(
			new Request(`${ORIGIN}/?major=7&build=72806`),
			env,
		);
		expect(missing.status).toBe(400);
	});

	it('rejects a form POST without a usable arch', async () => {
		const response = await client.index.$post({ form: { arch: '' } });
		expect(response.status).toBe(400);
	});

	it('answers 502 when the Tailscale index cannot be read', async () => {
		server.use(http.get(INDEX_URL, () => new HttpResponse(null, { status: 503 })));
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const response = await client.index.$get({
			query: {
				arch: 'apollolake',
				build: '72806',
				major: '7',
			},
		});
		expect(response.status).toBe(502);

		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			'[syno-registry] Catalog build failed',
			{
				error: expect.stringContaining('503'),
				platform: 'apollolake',
			},
		);
	});

	it('serves the package without a digest when the SPK cannot be hashed', async () => {
		server.use(
			http.get(INDEX_URL, () =>
				indexResponse({ archs: { dsm7: 'x86_64' }, version: '1.104.2' }),
			),
			http.get(SPK_URL, () => new HttpResponse(null, { status: 404 })),
		);
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

		const response = await client.index.$get({
			query: {
				arch: 'apollolake',
				build: '72806',
				major: '7',
			},
		});
		expect(response.status).toBe(200);

		const json = await response.json();
		// The `version` control proves the path syntax the two negatives rely on.
		expect(json).toHaveProperty('packages[0].version', '1.104.2-700104007');
		expect(json).not.toHaveProperty('packages[0].md5');
		expect(json).not.toHaveProperty('packages[0].size');

		expect(warnSpy).toHaveBeenCalledExactlyOnceWith(
			'[syno-registry] Serving entry without a digest',
			{
				error: expect.stringContaining('404'),
				filename: 'tailscale-x86_64-1.104.2-700104007-dsm7.spk',
			},
		);
	});

	it('serves the icon the catalog points at', async () => {
		const response = await app.fetch(
			new Request(`${ORIGIN}/tailscale/icon.svg`),
			env,
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('image/svg+xml');

		const text = await response.text();
		expect(text).toContain('<svg');
	});

	it('answers 404 for a package or file this registry does not serve', async () => {
		for (const path of [
			'/unknown/icon.svg',
			'/tailscale/icon.png',
			'/tailscale/1.104.7/tailscale-x86_64-1.104.7-700104007-dsm7.spk',
			'/unknown/release/file.spk',
		]) {
			const response = await app.fetch(new Request(`${ORIGIN}${path}`), env);
			expect(response.status, path).toBe(404);
		}
	});
});
