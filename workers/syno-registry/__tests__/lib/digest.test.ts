import { afterEach, describe, it, vi } from 'vite-plus/test';

import { createUncachedOrigin, getCatalog } from '#/tests/helpers.ts';
import { mockTailscale } from '#/tests/mocks/tailscale.mock.ts';

const DEVICE = {
	arch: 'apollolake',
	major: '7',
};
const HELLO_MD5 = '5d41402abc4b2a76b9719d911017c592';
const SPKS = {
	dsm7: {
		x86_64: 'tailscale-x86_64-1.106.6-700106006-dsm7.spk',
	},
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe('the digest of an `.spk`', () => {
	it('is computed once, then read from the cache', async ({ expect }) => {
		const calls = mockTailscale({
			spks: SPKS,
		});
		const origin = createUncachedOrigin();

		await getCatalog(DEVICE, origin);
		const response = await getCatalog(DEVICE, origin);

		const json = await response.json();
		expect(json).toHaveProperty('packages[0].md5', HELLO_MD5);
		expect(json).toHaveProperty('packages[0].size', 5);
		expect(calls.downloads).toBe(1);
	});

	it.for([
		{
			body: 'not json',
			name: 'is not JSON',
		},
		{
			body: '{"md5":"5d41"}',
			name: 'has the wrong shape',
		},
	])('is computed again when the cached one $name', async ({ body }, { expect }) => {
		const calls = mockTailscale({
			spks: SPKS,
		});

		const origin = createUncachedOrigin();
		const put = vi.spyOn(caches.default, 'put');

		await getCatalog(DEVICE, origin);
		const [key] = put.mock.calls[0] ?? [];
		if (key === undefined) {
			throw new Error('The first request cached no digest');
		}
		await caches.default.put(
			key,
			new Response(body, {
				headers: {
					'Cache-Control': 'max-age=60',
				},
			}),
		);

		const response = await getCatalog(DEVICE, origin);
		const json = await response.json();
		expect(json).toHaveProperty('packages[0].md5', HELLO_MD5);
		expect(calls.downloads).toBe(2);

		await getCatalog(DEVICE, origin);
		expect(calls.downloads).toBe(2);
	});

	it.for([
		{
			message: 'Failed to read a digest: Error: cache down',
			method: 'match' as const,
		},
		{
			message: 'Failed to write a digest: Error: cache down',
			method: 'put' as const,
		},
	])(
		'is still served when the cache fails to `$method`',
		async ({ message, method }, { expect }) => {
			mockTailscale({
				spks: SPKS,
			});

			vi.spyOn(caches.default, method).mockRejectedValue(new Error('cache down'));
			const warned = vi.spyOn(console, 'warn').mockReturnValue();

			const response = await getCatalog(DEVICE);
			expect(response.status).toBe(200);

			const json = await response.json();
			expect(json).toHaveProperty('packages[0].md5', HELLO_MD5);
			expect(warned).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({
					category: 'syno-registry.digest',
					error: expect.objectContaining({
						message,
					}),
					message: 'Digest cache failed',
				}),
			);
		},
	);
});
