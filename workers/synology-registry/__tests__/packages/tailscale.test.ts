import type { Catalog } from '@nurodev/synology-registry';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, it, vi } from 'vite-plus/test';

import { tailscale } from '#/packages/tailscale/index.ts';
import { createRegistryOf, createUncachedOrigin, getCatalog } from '#/tests/helpers.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import { INDEX_URL, mockTailscale } from '#/tests/mocks/tailscale.mock.ts';

const registry = createRegistryOf(tailscale);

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

describe('the Tailscale entry', () => {
	it('answers a DSM 7.2 device with the full entry', async ({ expect }) => {
		mockTailscale({
			spks: {
				dsm7: {
					x86_64: DSM_7_X86_64,
				},
			},
		});

		const origin = createUncachedOrigin();

		const response = await getCatalog(registry, DSM_7_2_PARAMS, origin);
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual(expectedCatalog(origin));
	});

	it('for DSM 6 is the DSM 6 build, from `major` over `build`', async ({ expect }) => {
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

		const response = await getCatalog(registry, {
			arch: 'apollolake',
			build: '72806',
			major: '6',
		});

		const json = await response.json();
		expect(json).toHaveProperty('packages[0].version', '1.106.6-600106006');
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

		const response = await getCatalog(registry, {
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

		const named = await getCatalog(registry, {
			arch: 'monaco',
			major: '7',
		});
		const namedJson = await named.json();
		expect(namedJson).toHaveProperty(
			'packages[0].link',
			`${INDEX_URL}${DSM_7_MONACO}`,
		);

		const family = await getCatalog(registry, {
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

		const response = await getCatalog(registry, {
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

		const response = await getCatalog(registry, {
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

describe('a failed Tailscale upstream', () => {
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

		const response = await getCatalog(registry, {
			arch: 'apollolake',
			major: '7',
		});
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

		const response = await getCatalog(registry, {
			arch: 'apollolake',
			major: '7',
		});
		expect(response.status).toBe(502);
		expect(logged).toHaveBeenCalledOnce();
	});
});

describe('the Tailscale icon', () => {
	it('is served where the catalog points', async ({ expect }) => {
		const response = await registry.fetch(
			`${createUncachedOrigin()}/tailscale/icon.svg`,
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('public, max-age=86400');
		expect(response.headers.get('Content-Type')).toBe('image/svg+xml');

		const text = await response.text();
		expect(text).toMatch(/^<svg [^]+<\/svg>\s*$/u);
	});
});
