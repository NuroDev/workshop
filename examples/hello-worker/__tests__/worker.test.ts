// Runs inside workerd. The worker module is imported directly rather than
// reached over HTTP, so its handler is exercised in the real runtime.
import { describe, test } from '@vitest/runner';

import worker from '../src/index';

const ctx = { waitUntil: () => {} };

describe('hello worker', () => {
	test('greets using the request path', async () => {
		const response = await worker.fetch(
			new Request('http://example.test/nanoflare'),
			{},
			ctx,
		);
		const body = await response.text();

		// `expect` is not wired up inside workerd yet, so assertions throw
		// directly. See the package roadmap.
		if (body !== 'Hello from /nanoflare!') {
			throw new Error(`unexpected body: ${body}`);
		}
	});

	test('serves JSON on /json', async () => {
		const response = await worker.fetch(
			new Request('http://example.test/json'),
			{},
			ctx,
		);
		const body = await response.text();

		if (body !== '{"ok":true,"runtime":"workerd"}') {
			throw new Error(`unexpected body: ${body}`);
		}
	});
});
