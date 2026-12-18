import { randomBytes } from 'node:crypto';

import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';

import type config from '#/cloudflare.config.ts';

function createSecret(): ReturnType<typeof bindings.text> {
	return bindings.text(randomBytes(32).toString('hex'));
}

// Runs the Worker that `task:build` wrote to `.cloudflare/output`, which is what a deploy uploads.
const server = createTestServer({
	workers: [
		{
			envOverrides: {
				// The secrets are made up for each run, so the tests need none of the real ones.
				AUTH_TOKEN: createSecret(),
				// The local runtime has no jurisdictions, which `eu` asks for.
				DATA_LOCATION: bindings.text('auto'),
				JWT_SECRET: createSecret(),
				PASSWORD_HASH: createSecret(),
				SIGNING_KEY: createSecret(),
			},
			projectDir: new URL('../', import.meta.url),
		},
	],
});

const worker = server.getWorker<{ default: typeof config }>();

beforeAll(async () => {
	await server.listen();
});

afterAll(async () => {
	await server.close();
});

describe('the PDS Worker', () => {
	it('reports that it is healthy', async ({ expect }) => {
		const response = await server.fetch('/xrpc/_health');
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toMatchObject({ status: 'ok' });
	});

	it('serves the DID of the account', async ({ expect }) => {
		const env = await worker.getEnv();

		const response = await server.fetch('/.well-known/atproto-did');
		expect(response.status).toBe(200);

		const text = await response.text();
		expect(text).toBe(env.DID);
	});

	it('serves a DID document that names the account and its handle', async ({
		expect,
	}) => {
		const env = await worker.getEnv();

		const response = await server.fetch('/.well-known/did.json');
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toMatchObject({
			alsoKnownAs: [`at://${env.HANDLE}`],
			id: env.DID,
		});
	});

	it('describes itself as the server of the account', async ({ expect }) => {
		const env = await worker.getEnv();

		const response = await server.fetch('/xrpc/com.atproto.server.describeServer');
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toMatchObject({ did: env.DID });
	});

	it.for([
		{ method: 'POST', path: '/xrpc/com.atproto.repo.createRecord' },
		{ method: 'POST', path: '/xrpc/com.atproto.repo.deleteRecord' },
		{ method: 'GET', path: '/xrpc/com.atproto.server.getSession' },
	])(
		'rejects $method $path without credentials',
		async ({ method, path }, { expect }) => {
			const response = await server.fetch(path, { method });
			expect(response.status).toBe(401);
		},
	);

	it('answers an unknown path with a 404', async ({ expect }) => {
		const response = await server.fetch('/not-a-route');
		expect(response.status).toBe(404);
	});
});
