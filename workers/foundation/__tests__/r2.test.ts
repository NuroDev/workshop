import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vite-plus/test';

describe('R2 storage', () => {
	it('should put and get an object', async () => {
		const key = `test/${crypto.randomUUID()}.txt`;
		const body = 'hello world';

		await env.BLOB_ASSETS.put(key, body, {
			httpMetadata: { contentType: 'text/plain' },
		});

		const object = await env.BLOB_ASSETS.get(key);

		expect(object).not.toBeNull();
		expect(await object!.text()).toBe('hello world');
		expect(object!.httpMetadata?.contentType).toBe('text/plain');
	});

	it('should return null for non-existent key', async () => {
		const object = await env.BLOB_ASSETS.get('does-not-exist');
		expect(object).toBeNull();
	});

	it('should overwrite existing object', async () => {
		const key = `test/${crypto.randomUUID()}.txt`;

		await env.BLOB_ASSETS.put(key, 'version 1');
		await env.BLOB_ASSETS.put(key, 'version 2');

		const object = await env.BLOB_ASSETS.get(key);
		expect(await object!.text()).toBe('version 2');
	});

	it('should delete an object', async () => {
		const key = `test/${crypto.randomUUID()}.txt`;

		await env.BLOB_ASSETS.put(key, 'to be deleted');
		await env.BLOB_ASSETS.delete(key);

		const object = await env.BLOB_ASSETS.get(key);
		expect(object).toBeNull();
	});

	it('should store binary data', async () => {
		const key = `test/${crypto.randomUUID()}.bin`;
		const data = new Uint8Array([0, 1, 2, 3, 255]);

		await env.BLOB_ASSETS.put(key, data, {
			httpMetadata: { contentType: 'application/octet-stream' },
		});

		const object = await env.BLOB_ASSETS.get(key);
		const buffer = await object!.arrayBuffer();

		expect(new Uint8Array(buffer)).toEqual(data);
	});
});
