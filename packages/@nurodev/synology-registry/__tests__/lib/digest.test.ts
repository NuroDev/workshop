import { afterEach, describe, it, vi } from 'vite-plus/test';

import { createUncachedOrigin, getCatalog } from '#/tests/helpers.ts';
import { mockUpstream } from '#/tests/mocks/upstream.mock.ts';

const DSM_6_DEVICE = {
	arch: 'apollolake',
	major: '6',
};
const HELLO_MD5 = '5d41402abc4b2a76b9719d911017c592';

afterEach(() => {
	vi.restoreAllMocks();
});

describe('the digest of an `.spk`', () => {
	it('is computed once, then read from the cache', async ({ expect }) => {
		const calls = mockUpstream();
		const origin = createUncachedOrigin();

		await getCatalog(DSM_6_DEVICE, origin);
		const response = await getCatalog(DSM_6_DEVICE, origin);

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
		const calls = mockUpstream();

		const origin = createUncachedOrigin();
		const put = vi.spyOn(caches.default, 'put');

		await getCatalog(DSM_6_DEVICE, origin);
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

		const response = await getCatalog(DSM_6_DEVICE, origin);
		const json = await response.json();
		expect(json).toHaveProperty('packages[0].md5', HELLO_MD5);
		expect(calls.downloads).toBe(2);

		await getCatalog(DSM_6_DEVICE, origin);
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
			mockUpstream();

			vi.spyOn(caches.default, method).mockRejectedValue(new Error('cache down'));
			const warned = vi.spyOn(console, 'warn').mockReturnValue();

			const response = await getCatalog(DSM_6_DEVICE);
			expect(response.status).toBe(200);

			const json = await response.json();
			expect(json).toHaveProperty('packages[0].md5', HELLO_MD5);
			expect(warned).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({
					category: 'synology-registry.digest',
					error: expect.objectContaining({
						message,
					}),
					message: 'Digest cache failed',
				}),
			);
		},
	);
});
