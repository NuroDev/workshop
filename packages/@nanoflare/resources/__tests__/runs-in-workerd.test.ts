import { fileURLToPath } from 'node:url';

import { bundleWorker } from '@nanoflare/bundle';
import { serve, type WorkerdRuntime } from '@nanoflare/runtime';
import { Result } from 'better-result';
import { afterEach, describe, expect, it } from 'vitest';

const FIXTURE = fileURLToPath(new URL('fixtures/declared.worker.ts', import.meta.url));

describe('a declared worker inside workerd', () => {
	let runtime: WorkerdRuntime | undefined;

	afterEach(async () => {
		await runtime?.dispose();
		runtime = undefined;
	});

	it('is accepted as a workerd default export and serves requests', async () => {
		// workerd validates the default export and rejects anything that is not
		// a handler, so this guards `worker()` attaching its config in a way
		// workerd tolerates (a non-enumerable symbol, not a plain property).
		const bundled = await bundleWorker({
			alias: {
				'~/index': fileURLToPath(new URL('../src/index.ts', import.meta.url)),
			},
			entry: FIXTURE,
		});
		expect(Result.isOk(bundled), JSON.stringify(bundled)).toBe(true);
		if (!Result.isOk(bundled)) return;

		const started = await serve({
			onStderrLine: () => {},
			onStdoutLine: () => {},
			port: 0,
			workers: [{ name: 'declared', source: bundled.value }],
		});
		expect(Result.isOk(started), JSON.stringify(started)).toBe(true);
		if (!Result.isOk(started)) return;
		runtime = started.value;

		const response = await fetch(new URL('/hi', runtime.url));
		expect(await response.json()).toStrictEqual({ ok: true, path: '/hi' });
	});
});
