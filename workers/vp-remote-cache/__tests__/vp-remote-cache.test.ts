import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

import type config from '#/cloudflare.config.ts';

const CACHE_TOKEN = 'placeholder-token';

/**
 * The CBOR map `{ key: h'01', secondary_key: h'02' }`, as the Vite+ client sends it to
 * read an entry.
 */
const FETCH_BODY = Uint8Array.fromHex('a2636b657941016d7365636f6e646172795f6b65794102');

const server = createTestServer({
	workers: [
		{
			envOverrides: {
				CACHE_TOKEN: bindings.text(CACHE_TOKEN),
			},
			projectDir: new URL('../', import.meta.url),
		},
	],
});

const worker = server.getWorker<{ default: typeof config }>();

async function fetchEntry(
	namespace: string,
	token: string,
): ReturnType<typeof server.fetch> {
	return server.fetch(`/projects/${namespace}/fetch`, {
		body: FETCH_BODY,
		headers: {
			'Content-Type': 'application/cbor',
			'X-Remote-Cache-Token': token,
		},
		method: 'POST',
	});
}

beforeAll(async () => {
	await server.listen();
	await worker.applyD1Migrations('INDEX', {
		dir: 'node_modules/@nurodev/vp-remote-cache/migrations',
	});
	await worker.applyD1Migrations('INDEX');
});

afterAll(async () => {
	await server.close();
});

describe('the vp-remote-cache Worker', () => {
	it('registers the namespace that CI uploads to', async ({ expect }) => {
		const { INDEX } = await worker.getEnv();

		const { results } = await INDEX.prepare(
			'SELECT scope_id, endpoint, repository, branch, pull_requests FROM scopes',
		).all();
		expect(results).toEqual([
			{
				branch: 'refs/heads/main',
				endpoint: 'https://vp-remote-cache.nuro.workers.dev/projects/workshop',
				pull_requests: 0,
				repository: 'NuroDev/workshop',
				scope_id: 'workshop',
			},
		]);
	});

	it('answers a key that has no entry with a 404', async ({ expect }) => {
		const response = await fetchEntry('workshop', CACHE_TOKEN);
		expect(response.status).toBe(404);

		const body = await response.text();
		expect(body).toBe('Not found');
	});

	it('refuses a request with the wrong cache token', async ({ expect }) => {
		const response = await fetchEntry('workshop', 'wrong-token');
		expect(response.status).toBe(401);

		const body = await response.text();
		expect(body).toBe('Invalid credentials');
	});

	it('refuses an upload without a token from GitHub', async ({ expect }) => {
		const response = await server.fetch('/projects/workshop/store', {
			headers: {
				'X-Remote-Cache-Token': CACHE_TOKEN,
			},
			method: 'POST',
		});
		expect(response.status).toBe(401);
	});
});
