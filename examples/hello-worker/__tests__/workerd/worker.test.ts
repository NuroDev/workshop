// Runs inside workerd. The worker module is imported directly rather than
// reached over HTTP, so its handler is exercised in the real runtime.
import { describe, test } from '@vitest/runner';

import worker from '../../src/index';

async function bodyOf(path: string): Promise<string> {
	const response = await worker.fetch(new Request(`http://example.test${path}`));
	return response.text();
}

describe('hello worker', () => {
	test('greets using the request path', async () => {
		const body = await bodyOf('/nanoflare');
		// `expect` is not wired up inside workerd yet, so assertions throw
		// directly. See the package roadmap.
		if (body !== 'Hello from /nanoflare!') {
			throw new Error(`unexpected body: ${body}`);
		}
	});

	test('serves JSON on /json', async () => {
		const body = await bodyOf('/json');
		if (body !== '{"ok":true,"runtime":"workerd"}') {
			throw new Error(`unexpected body: ${body}`);
		}
	});
});
