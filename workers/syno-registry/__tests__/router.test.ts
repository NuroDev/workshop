import { exports } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, it, vi } from 'vite-plus/test';

import type { Catalog } from '#/lib/catalog.ts';
import { createUncachedOrigin, getCatalog } from '#/tests/helpers.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import { INDEX_URL, mockTailscale } from '#/tests/mocks/tailscale.mock.ts';

const DSM_6_X86_64 = 'tailscale-x86_64-1.106.6-600106006-dsm6.spk';
const DSM_7_X86_64 = 'tailscale-x86_64-1.106.6-700106006-dsm7.spk';
const DSM_7_MONACO = 'tailscale-monaco-1.106.6-700106006-dsm7.spk';
const DSM_7_ARMV7 = 'tailscale-armv7-1.106.6-700106006-dsm7.spk';
const DSM_7_2_PARAMS = {
	arch: 'apollolake',
	build: '72806',
	language: 'enu',
	major: '7',
	minor: '2',
	package_update_channel: 'stable',
	timezone: 'London',
	unique: 'synology_apollolake_920+',
} as const satisfies Record<string, string>;

function expectedCatalog(origin: string): Catalog {
	return {
		packages: [
			{
				desc: 'Connect all your devices using WireGuard, without the hassle.',
				distributor: 'Tailscale, Inc.',
				distributor_url: 'https://tailscale.com',
				dname: 'Tailscale',
				download_count: 0,
				link: 'https://pkgs.tailscale.com/stable/tailscale-x86_64-1.106.6-700106006-dsm7.spk',
				maintainer: 'Tailscale, Inc.',
				maintainer_url: 'https://github.com/tailscale/tailscale',
				md5: '5d41402abc4b2a76b9719d911017c592',
				package: 'Tailscale',
				price: 0,
				qinst: true,
				qstart: true,
				qupgrade: true,
				recent_download_count: 0,
				size: 5,
				thumbnail: [`${origin}/tailscale/icon.svg`],
				version: '1.106.6-700106006',
			},
		],
	};
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('a catalog request', () => {
	it('sent as a `GET` answers with the full Tailscale entry', async ({ expect }) => {
		mockTailscale({
			spks: {
				dsm7: {
					x86_64: DSM_7_X86_64,
				},
			},
		});

		const origin = createUncachedOrigin();

		const response = await getCatalog(DSM_7_2_PARAMS, origin);
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual(expectedCatalog(origin));
	});

	it.for([
		{
			encode: () => new URLSearchParams(DSM_7_2_PARAMS),
			name: 'a urlencoded',
		},
		{
			encode: () => {
				const form = new FormData();
				for (const [name, value] of Object.entries(DSM_7_2_PARAMS)) {
					form.set(name, value);
				}
				return form;
			},
			name: 'a multipart',
		},
	])(
		'sent as $name `POST` answers the same as a `GET`',
		async ({ encode }, { expect }) => {
			mockTailscale({
				spks: {
					dsm7: {
						x86_64: DSM_7_X86_64,
					},
				},
			});
			const origin = createUncachedOrigin();

			const response = await exports.default.fetch(`${origin}/`, {
				body: encode(),
				method: 'POST',
			});
			expect(response.status).toBe(200);

			const json = await response.json();
			expect(json).toEqual(expectedCatalog(origin));
		},
	);

	it.for([
		{
			name: 'no `arch`',
			query: 'major=7&build=72806',
		},
		{
			name: 'an empty `arch`',
			query: 'arch=&major=7',
		},
		{
			name: 'a blank `arch`',
			query: 'arch=%20%20&major=7',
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

		const postedJson = await posted.json();
		expect(postedJson).toEqual({
			error: 'Missing or malformed `arch` parameter',
		});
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
		mockTailscale({
			spks: {
				dsm7: {
					x86_64: DSM_7_X86_64,
				},
			},
		});

		const response = await getCatalog({
			arch: ' apollolake ',
			major: '7',
		});

		const json = await response.json();
		expect(json).toHaveProperty('packages.length', 1);
	});
});

describe('the DSM version', () => {
	it.for<{ expected: string; name: string; params: Record<string, string> }>([
		{
			expected: '1.106.6-600106006',
			name: '`major` over `build`',
			params: {
				build: '72806',
				major: '6',
			},
		},
		{
			expected: '1.106.6-700106006',
			name: '7 from the first DSM 7 build',
			params: {
				build: '40000',
			},
		},
		{
			expected: '1.106.6-600106006',
			name: '6 from the build before it',
			params: {
				build: '39999',
			},
		},
		{
			expected: '1.106.6-700106006',
			name: '`build` when `major` is empty',
			params: {
				build: '72806',
				major: '',
			},
		},
		{
			expected: '1.106.6-600106006',
			name: '6 when neither is readable',
			params: {
				build: 'x',
				major: '-7',
			},
		},
		{
			expected: '1.106.6-600106006',
			name: '6 when neither is sent',
			params: {},
		},
	])('is $name', async ({ expected, params }, { expect }) => {
		mockTailscale({
			spks: {
				dsm6: {
					x86_64: DSM_6_X86_64,
				},
				dsm7: {
					x86_64: DSM_7_X86_64,
				},
			},
		});

		const response = await getCatalog({
			arch: 'apollolake',
			...params,
		});

		const json = await response.json();
		expect(json).toHaveProperty('packages[0].version', expected);
	});
});

describe('the Tailscale build', () => {
	it('for `x86` is the `x86_64` one', async ({ expect }) => {
		mockTailscale({
			spks: {
				dsm7: {
					i686: 'tailscale-i686-1.106.6-700106006-dsm7.spk',
					x86_64: DSM_7_X86_64,
				},
			},
		});

		const response = await getCatalog({
			arch: 'x86',
			major: '7',
		});

		const json = await response.json();
		expect(json).toHaveProperty('packages[0].link', `${INDEX_URL}${DSM_7_X86_64}`);
	});

	it('for a platform built by name beats the build of its family', async ({
		expect,
	}) => {
		mockTailscale({
			spks: {
				dsm7: {
					armv7: DSM_7_ARMV7,
					monaco: DSM_7_MONACO,
				},
			},
		});

		const named = await getCatalog({
			arch: 'monaco',
			major: '7',
		});
		const namedJson = await named.json();
		expect(namedJson).toHaveProperty(
			'packages[0].link',
			`${INDEX_URL}${DSM_7_MONACO}`,
		);

		const family = await getCatalog({
			arch: 'alpine4k',
			major: '7',
		});
		const familyJson = await family.json();
		expect(familyJson).toHaveProperty(
			'packages[0].link',
			`${INDEX_URL}${DSM_7_ARMV7}`,
		);
	});

	it('for a platform in no family is the one built by name', async ({ expect }) => {
		mockTailscale({
			spks: {
				dsm7: {
					'88f6281': 'tailscale-88f6281-1.106.6-700106006-dsm7.spk',
				},
			},
		});

		const response = await getCatalog({
			arch: '88f6281',
			major: '7',
		});

		const json = await response.json();
		expect(json).toHaveProperty('packages[0].version', '1.106.6-700106006');
	});

	it.for([
		{
			arch: 'qoriq',
			major: '7',
			name: 'a platform Tailscale does not build for',
		},
		{
			arch: 'apollolake',
			major: '5',
			name: 'a DSM version it does not build for',
		},
		{
			arch: 'constructor',
			major: '7',
			name: 'the platform `constructor`',
		},
		{
			arch: '__proto__',
			major: '7',
			name: 'the platform `__proto__`',
		},
	])('for $name leaves the catalog empty', async ({ arch, major }, { expect }) => {
		mockTailscale({
			spks: {
				dsm7: {
					x86_64: DSM_7_X86_64,
				},
			},
		});

		const response = await getCatalog({
			arch,
			major,
		});
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			packages: [],
		});
	});
});

describe('a failed upstream', () => {
	it.for([
		{
			name: 'an index that is down',
			reason: 'HTTP 503',
			respond: () =>
				new HttpResponse(null, {
					status: 503,
				}),
		},
		{
			name: 'an index with no Synology packages',
			reason: 'failed validation',
			respond: () =>
				HttpResponse.json({
					Version: '1.106.6',
				}),
		},
		{
			name: 'a filename with no version',
			reason: 'tailscale-x86_64-latest.spk',
			respond: () =>
				HttpResponse.json({
					SPKs: {
						dsm7: {
							x86_64: 'tailscale-x86_64-latest.spk',
						},
					},
				}),
		},
	])('with $name is a 502', async ({ reason, respond }, { expect }) => {
		server.use(http.get(INDEX_URL, respond));
		const logged = vi.spyOn(console, 'error').mockReturnValue();

		const response = await getCatalog({
			arch: 'apollolake',
			major: '7',
		});
		expect(response.status).toBe(502);

		const json = await response.json();
		expect(json).toEqual({
			error: 'An upstream package source is unavailable',
		});
		expect(logged).toHaveBeenCalledExactlyOnceWith({
			category: 'syno-registry.router',
			error: expect.objectContaining({
				message: expect.stringContaining(reason),
			}),
			message: 'Catalog build failed',
			package: 'tailscale',
			platform: 'apollolake',
		});
	});

	it.for([
		{
			name: 'is missing',
			spk: () =>
				new HttpResponse(null, {
					status: 404,
				}),
		},
		{
			name: 'has no content',
			spk: () =>
				new HttpResponse(null, {
					status: 200,
				}),
		},
		{
			name: 'breaks off half way',
			spk: () => {
				const body = new ReadableStream<Uint8Array>({
					pull: (controller) => {
						controller.error(new Error('connection lost'));
					},
					start: (controller) => {
						controller.enqueue(new TextEncoder().encode('hel'));
					},
				});
				return new HttpResponse(body);
			},
		},
	])('with an `.spk` that $name is a 502', async ({ spk }, { expect }) => {
		mockTailscale({
			spk,
			spks: {
				dsm7: {
					x86_64: DSM_7_X86_64,
				},
			},
		});

		const logged = vi.spyOn(console, 'error').mockReturnValue();

		const response = await getCatalog({
			arch: 'apollolake',
			major: '7',
		});
		expect(response.status).toBe(502);
		expect(logged).toHaveBeenCalledOnce();
	});
});

describe('the icon', () => {
	it('is served where the catalog points', async ({ expect }) => {
		const response = await exports.default.fetch(
			`${createUncachedOrigin()}/tailscale/icon.svg`,
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('public, max-age=86400');
		expect(response.headers.get('Content-Type')).toBe('image/svg+xml');

		const text = await response.text();
		expect(text).toMatch(/^<svg [^]+<\/svg>\s*$/u);
	});

	it.for([
		{
			name: 'an unknown package',
			path: 'unknown/icon.svg',
		},
		{
			name: 'an unknown filename',
			path: 'tailscale/icon.png',
		},
	])('of $name is a 404', async ({ path }, { expect }) => {
		const response = await exports.default.fetch(`${createUncachedOrigin()}/${path}`);
		expect(response.status).toBe(404);
	});
});
