import type { Catalog } from '@nurodev/synology-registry';
import { exports } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, it, vi } from 'vite-plus/test';

import { createUncachedOrigin, getCatalog } from '#/tests/helpers.ts';
import { mockRex, RELEASE_URL } from '#/tests/mocks/rex.mock.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import { mockTailscale } from '#/tests/mocks/tailscale.mock.ts';

const DSM_7_X86_64 = {
	arch: 'v1000',
	build: '90080',
	major: '7',
};

async function mockUpstreams(): Promise<void> {
	await mockRex({
		archives: {
			amd64: new TextEncoder().encode('rex linux amd64 release archive'),
		},
	});
	mockTailscale({
		spks: {
			dsm7: {
				x86_64: 'tailscale-x86_64-1.106.6-700106006-dsm7.spk',
			},
		},
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('the catalog', () => {
	it('lists the entries in the order of `src/index.ts`', async ({ expect }) => {
		await mockUpstreams();

		const response = await getCatalog(exports.default, DSM_7_X86_64);
		const catalog = await response.json<Catalog>();
		expect(catalog.packages.map((entry) => entry.package)).toEqual([
			'rex',
			'Tailscale',
		]);
	});

	it('is empty for a device that no entry fits', async ({ expect }) => {
		await mockUpstreams();

		const response = await getCatalog(exports.default, {
			arch: 'alpine',
			major: '6',
		});
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			packages: [],
		});
	});

	it('is a 502 when one entry fails', async ({ expect }) => {
		await mockUpstreams();
		server.use(
			http.get(
				RELEASE_URL,
				() =>
					new HttpResponse(null, {
						status: 503,
					}),
			),
		);
		const logged = vi.spyOn(console, 'error').mockReturnValue();

		const response = await getCatalog(exports.default, DSM_7_X86_64);
		expect(response.status).toBe(502);
		expect(logged).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				message: 'Catalog build failed',
				package: 'rex',
			}),
		);
	});
});

describe('the Worker', () => {
	it.for([
		{
			contentType: 'image/png',
			path: 'rex/icon.png',
		},
		{
			contentType: 'image/svg+xml',
			path: 'tailscale/icon.svg',
		},
	])('serves the icon at $path', async ({ contentType, path }, { expect }) => {
		const response = await exports.default.fetch(`${createUncachedOrigin()}/${path}`);
		expect(response.status).toBe(200);
		expect(response.headers.get('Content-Type')).toBe(contentType);
	});

	it('serves the Rex `.spk` that the catalog links', async ({ expect }) => {
		await mockUpstreams();

		const catalog = await (
			await getCatalog(exports.default, DSM_7_X86_64)
		).json<Catalog>();
		const entry = catalog.packages.find(({ package: name }) => name === 'rex');

		const response = await exports.default.fetch(entry?.link ?? '');
		expect(response.status).toBe(200);
		expect(response.headers.get('Content-Length')).toBe(String(entry?.size));
	});
});
