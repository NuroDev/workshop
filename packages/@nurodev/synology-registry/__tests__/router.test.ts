import { exports } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, it, vi } from 'vite-plus/test';

import type { Catalog, CatalogEntry } from '#/index.ts';
import { createUncachedOrigin, getCatalog } from '#/tests/helpers.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import {
	BUILT_ICON,
	BUILT_RELEASE_URL,
	encodeBuiltSpk,
	UPSTREAM_ICON,
	UPSTREAM_URL,
} from '#/tests/worker.ts';

const DSM_7_X86_64 = {
	arch: 'apollolake',
	build: '72806',
	major: '7',
} as const satisfies Record<string, string>;

const HELLO_MD5 = '5d41402abc4b2a76b9719d911017c592';

afterEach(() => {
	vi.restoreAllMocks();
});

function respondDown(): Response {
	return new HttpResponse(null, {
		status: 503,
	});
}

async function md5(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	return new Uint8Array(await crypto.subtle.digest('MD5', bytes)).toHex();
}

async function getBuiltEntry(): Promise<CatalogEntry> {
	const response = await getCatalog(DSM_7_X86_64);
	const catalog: Catalog = await response.json();
	const entry = catalog.packages.find(({ package: name }) => name === 'built');
	if (entry === undefined) throw new Error('The catalog has no built entry');
	return entry;
}

function expectedCatalog(origin: string, builtMd5: string): Catalog {
	const info = (
		id: string,
		icon: string,
	): Omit<CatalogEntry, 'link' | 'md5' | 'size' | 'version'> => ({
		desc: `The ${id} package`,
		distributor: id,
		distributor_url: `https://${id}.test`,
		dname: id,
		download_count: 0,
		maintainer: id,
		maintainer_url: `https://${id}.test`,
		package: id,
		price: 0,
		qinst: true,
		qstart: true,
		qupgrade: true,
		recent_download_count: 0,
		thumbnail: [`${origin}/${id}/${icon}`],
	});

	return {
		packages: [
			{
				...info('upstream', 'icon.svg'),
				link: `${UPSTREAM_URL}spk/upstream-1.0.0-dsm7.spk`,
				md5: HELLO_MD5,
				size: 5,
				version: '1.0.0-7',
			},
			{
				...info('built', 'icon.png'),
				link: `${origin}/built/a1b2c3d4/built-2.0.0-1.spk`,
				md5: builtMd5,
				size: encodeBuiltSpk('2.0.0-1').length,
				version: '2.0.0-1',
			},
		],
	};
}

describe('a catalog request', () => {
	it('sent as a `GET` lists every entry with a build, in the order of the packages', async ({
		expect,
	}) => {
		const origin = createUncachedOrigin();

		const response = await getCatalog(DSM_7_X86_64, origin);
		expect(response.status).toBe(200);

		const json = await response.json();
		const builtMd5 = await md5(encodeBuiltSpk('2.0.0-1'));
		expect(json).toEqual(expectedCatalog(origin, builtMd5));
	});

	it.for([
		{
			encode: () => new URLSearchParams(DSM_7_X86_64),
			name: 'a urlencoded',
		},
		{
			encode: () => {
				const form = new FormData();
				for (const [name, value] of Object.entries(DSM_7_X86_64)) {
					form.set(name, value);
				}
				return form;
			},
			name: 'a multipart',
		},
	])(
		'sent as $name `POST` answers the same as a `GET`',
		async ({ encode }, { expect }) => {
			const origin = createUncachedOrigin();

			const response = await exports.default.fetch(`${origin}/`, {
				body: encode(),
				method: 'POST',
			});
			expect(response.status).toBe(200);

			const json = await response.json();
			const builtMd5 = await md5(encodeBuiltSpk('2.0.0-1'));
			expect(json).toEqual(expectedCatalog(origin, builtMd5));
		},
	);

	it.for([
		{
			name: 'no `arch`',
			query: 'major=7',
		},
		{
			name: 'an empty `arch`',
			query: 'arch=&major=7',
		},
		{
			name: 'a blank `arch`',
			query: 'arch=%20&major=7',
		},
	])('with $name is a 400, by `GET` and by `POST`', async ({ query }, { expect }) => {
		const got = await exports.default.fetch(`${createUncachedOrigin()}/?${query}`);
		expect(got.status).toBe(400);

		const gotJson = await got.json();
		expect(gotJson).toEqual({
			error: 'Missing or malformed `arch` parameter',
		});

		const posted = await exports.default.fetch(`${createUncachedOrigin()}/`, {
			body: new URLSearchParams(query),
			method: 'POST',
		});
		expect(posted.status).toBe(400);
	});

	it('with a form that cannot be parsed is a 400', async ({ expect }) => {
		const response = await exports.default.fetch(`${createUncachedOrigin()}/`, {
			body: 'not a form',
			headers: {
				'Content-Type': 'multipart/form-data',
			},
			method: 'POST',
		});
		expect(response.status).toBe(400);
	});

	it('ignores spaces around `arch`', async ({ expect }) => {
		const response = await getCatalog({
			arch: ' apollolake ',
			major: '7',
		});

		const catalog: Catalog = await response.json();
		expect(catalog.packages.map(({ package: name }) => name)).toEqual([
			'upstream',
			'built',
		]);
	});
});

describe('the DSM major version', () => {
	it.for<{ expected: string; name: string; params: Record<string, string> }>([
		{
			expected: '1.0.0-6',
			name: '`major` over `build`',
			params: {
				build: '72806',
				major: '6',
			},
		},
		{
			expected: '1.0.0-7',
			name: '7 from the first DSM 7 `build`',
			params: {
				build: '40000',
			},
		},
		{
			expected: '1.0.0-6',
			name: '6 from the `build` before it',
			params: {
				build: '39999',
			},
		},
		{
			expected: '1.0.0-7',
			name: '`build` when `major` is empty',
			params: {
				build: '72806',
				major: '',
			},
		},
		{
			expected: '1.0.0-6',
			name: '6 when neither is readable',
			params: {
				build: 'x',
				major: '-7',
			},
		},
		{
			expected: '1.0.0-6',
			name: '6 when neither is sent',
			params: {},
		},
	])('is $name', async ({ expected, params }, { expect }) => {
		const response = await getCatalog({
			arch: 'apollolake',
			...params,
		});

		const json = await response.json();
		expect(json).toHaveProperty('packages[0].version', expected);
	});
});

describe('an entry with no build for the device', () => {
	it.for([
		{
			expected: ['built'],
			name: 'a platform of another family',
			params: {
				arch: 'alpine',
				major: '7',
			},
		},
		{
			expected: ['built'],
			name: 'a platform in no family',
			params: {
				arch: '88f6281',
				major: '7',
			},
		},
		{
			expected: [],
			name: 'a device that no package fits',
			params: {
				arch: 'alpine',
				major: '6',
			},
		},
	])('is left out for $name', async ({ expected, params }, { expect }) => {
		const response = await getCatalog(params);
		expect(response.status).toBe(200);

		const catalog: Catalog = await response.json();
		expect(catalog.packages.map(({ package: name }) => name)).toEqual(expected);
	});
});

describe('a failed entry', () => {
	it.for([
		{
			handler: http.get(`${UPSTREAM_URL}index.json`, respondDown),
			name: 'an upstream whose index is down',
			package: 'upstream',
			reason: 'HTTP 503',
		},
		{
			handler: http.get(BUILT_RELEASE_URL, respondDown),
			name: 'a built package whose release is down',
			package: 'built',
			reason: 'HTTP 503',
		},
		{
			handler: http.get(`${UPSTREAM_URL}spk/:filename`, respondDown),
			name: 'an upstream `.spk` that is down',
			package: 'upstream',
			reason: 'HTTP 503',
		},
		{
			handler: http.get(
				`${UPSTREAM_URL}spk/:filename`,
				() =>
					new HttpResponse(null, {
						status: 200,
					}),
			),
			name: 'an upstream `.spk` with no content',
			package: 'upstream',
			reason: 'empty response',
		},
		{
			handler: http.get(`${UPSTREAM_URL}spk/:filename`, () => {
				const body = new ReadableStream<Uint8Array>({
					pull: (controller) => {
						controller.error(new Error('connection lost'));
					},
					start: (controller) => {
						controller.enqueue(new TextEncoder().encode('hel'));
					},
				});
				return new HttpResponse(body);
			}),
			name: 'an upstream `.spk` that breaks off half way',
			package: 'upstream',
			reason: 'connection lost',
		},
	])(
		'fails the whole catalog with a 502 for $name',
		async ({ handler, package: id, reason }, { expect }) => {
			server.use(handler);
			const logged = vi.spyOn(console, 'error').mockReturnValue();

			const response = await getCatalog(DSM_7_X86_64);
			expect(response.status).toBe(502);

			const json = await response.json();
			expect(json).toEqual({
				error: 'An upstream package source is unavailable',
			});
			expect(logged).toHaveBeenCalledExactlyOnceWith({
				category: 'synology-registry.router',
				error: expect.objectContaining({
					message: expect.stringContaining(reason),
				}),
				message: 'Catalog build failed',
				package: id,
				platform: 'apollolake',
			});
		},
	);
});

describe('the icon', () => {
	it.for([
		{
			contentType: 'image/svg+xml',
			expected: new TextEncoder().encode(UPSTREAM_ICON),
			path: 'upstream/icon.svg',
		},
		{
			contentType: 'image/png',
			expected: BUILT_ICON,
			path: 'built/icon.png',
		},
	])(
		'at $path is served where the catalog points',
		async ({ contentType, expected, path }, { expect }) => {
			const response = await exports.default.fetch(
				`${createUncachedOrigin()}/${path}`,
			);
			expect(response.status).toBe(200);
			expect(response.headers.get('Cache-Control')).toBe('public, max-age=86400');
			expect(response.headers.get('Content-Type')).toBe(contentType);

			const bytes = new Uint8Array(await response.arrayBuffer());
			expect(bytes).toEqual(expected);
		},
	);

	it.for([
		{
			name: 'an unknown package',
			path: 'unknown/icon.svg',
		},
		{
			name: 'an unknown filename',
			path: 'upstream/icon.png',
		},
	])('of $name is a 404', async ({ path }, { expect }) => {
		const response = await exports.default.fetch(`${createUncachedOrigin()}/${path}`);
		expect(response.status).toBe(404);
	});
});

describe('a built `.spk`', () => {
	it('is served at its link with the `md5` and `size` of the catalog', async ({
		expect,
	}) => {
		const entry = await getBuiltEntry();

		const response = await exports.default.fetch(entry.link);
		expect(response.status).toBe(200);
		expect(response.headers.get('Content-Type')).toBe('application/octet-stream');
		expect(response.headers.get('Content-Length')).toBe(String(entry.size));

		const bytes = new Uint8Array(await response.arrayBuffer());
		expect(bytes).toEqual(encodeBuiltSpk('2.0.0-1'));

		const digest = await md5(bytes);
		expect(digest).toBe(entry.md5);
	});

	it.for([
		{
			name: 'a build that is not the current one',
			rewrite: (link: string) => link.replace('/a1b2c3d4/', '/00000000/'),
		},
		{
			name: 'a filename that is not the current one',
			rewrite: (link: string) => link.replace('2.0.0-1', '1.0.0-1'),
		},
		{
			name: 'a package that the registry does not build',
			rewrite: (link: string) => link.replace('/built/', '/upstream/'),
		},
		{
			name: 'an unknown package',
			rewrite: (link: string) => link.replace('/built/', '/unknown/'),
		},
	])('is a 404 for $name', async ({ rewrite }, { expect }) => {
		const entry = await getBuiltEntry();

		const response = await exports.default.fetch(rewrite(entry.link));
		expect(response.status).toBe(404);
	});

	it('is a 502 when its package fails', async ({ expect }) => {
		const entry = await getBuiltEntry();

		server.use(http.get(BUILT_RELEASE_URL, respondDown));
		const logged = vi.spyOn(console, 'error').mockReturnValue();

		const response = await exports.default.fetch(entry.link);
		expect(response.status).toBe(502);

		const json = await response.json();
		expect(json).toEqual({
			error: 'An upstream package source is unavailable',
		});
		expect(logged).toHaveBeenCalledExactlyOnceWith({
			category: 'synology-registry.router',
			error: expect.objectContaining({
				message: expect.stringContaining('HTTP 503'),
			}),
			message: 'Package build failed',
			package: 'built',
		});
	});
});
