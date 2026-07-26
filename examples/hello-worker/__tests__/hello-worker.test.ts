import { fileURLToPath } from 'node:url';

import { Result } from 'better-result';
import { type DevServer, parseConfig, startDevServer } from 'nanoflare';
import { afterEach, describe, expect, it } from 'vitest';

const EXAMPLE_DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

describe('hello-worker example', () => {
	let server: DevServer | undefined;

	afterEach(async () => {
		await server?.dispose();
		server = undefined;
	});

	it('serves the example worker through nanoflare', async () => {
		const config = parseConfig({
			entry: 'src/index.ts',
			name: 'hello-worker',
			port: 0,
		});
		expect(Result.isOk(config)).toBe(true);
		if (!Result.isOk(config)) return;

		const started = await startDevServer({
			config: config.value,
			cwd: EXAMPLE_DIR,
			onEvent: () => {},
		});
		expect(Result.isOk(started), JSON.stringify(started)).toBe(true);
		if (!Result.isOk(started)) return;
		server = started.value;

		const text = await fetch(new URL('/nanoflare', server.url));
		expect(text.status).toBe(200);
		expect(await text.text()).toBe('Hello from /nanoflare!');

		const json = await fetch(new URL('/json', server.url));
		expect(json.status).toBe(200);
		expect(await json.json()).toStrictEqual({ ok: true, runtime: 'workerd' });
	});
});
