import { createServer, type Server } from 'node:net';

import { Result } from 'better-result';
import { afterEach, describe, expect, it } from 'vitest';
import { WorkerdAddressInUseError, WorkerdStartupError } from '~/errors';
import { WorkerdRuntime } from '~/runtime';
import { defaultCompatibilityDate, resolveWorkerd } from '~/workerd';
import { generateWorkerdConfig } from '~/workerd-config';

function helloConfig(body: string, port = 0): string {
	return generateWorkerdConfig({
		address: `localhost:${port}`,
		entryService: 'user:hello',
		workers: [
			{
				compatibilityDate: '2026-07-21',
				modules: [
					{
						esModule: `export default { fetch() { return new Response(${JSON.stringify(body)}); } };`,
						name: 'index.mjs',
					},
				],
				name: 'user:hello',
			},
		],
	});
}

describe('resolveWorkerd', () => {
	it('resolves the binary and compatibility date', () => {
		const resolved = resolveWorkerd();

		expect(Result.isOk(resolved)).toBe(true);
		if (Result.isOk(resolved)) {
			expect(resolved.value.binaryPath).toMatch(/workerd/);
			expect(resolved.value.compatibilityDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			expect(
				defaultCompatibilityDate(resolved.value) <=
					new Date().toISOString().slice(0, 10),
			).toBe(true);
		}
	});
});

describe('WorkerdRuntime', () => {
	let runtime: WorkerdRuntime | undefined;
	let blocker: Server | undefined;

	afterEach(async () => {
		await runtime?.dispose();
		runtime = undefined;
		blocker?.close();
		blocker = undefined;
	});

	it('serves a worker on an ephemeral port', async () => {
		const stdout: Array<string> = [];
		const started = await WorkerdRuntime.start({
			config: helloConfig('hello from workerd'),
			onStderrLine: () => {},
			onStdoutLine: (line) => stdout.push(line),
		});

		expect(Result.isOk(started), `start failed: ${JSON.stringify(started)}`).toBe(
			true,
		);
		if (!Result.isOk(started)) return;
		runtime = started.value;

		expect(runtime.port).toBeGreaterThan(0);
		expect(runtime.url.href).toBe(`http://localhost:${runtime.port}/`);

		const response = await fetch(runtime.url);
		expect(response.status).toBe(200);
		expect(await response.text()).toBe('hello from workerd');
	});

	it('escapes tricky module source end-to-end', async () => {
		const tricky = 'quotes " backslash \\ newline\nunicode 世界 🚀 backtick `';
		const started = await WorkerdRuntime.start({
			config: helloConfig(tricky),
			onStderrLine: () => {},
			onStdoutLine: () => {},
		});

		expect(Result.isOk(started)).toBe(true);
		if (!Result.isOk(started)) return;
		runtime = started.value;

		expect(await (await fetch(runtime.url)).text()).toBe(tricky);
	});

	it('resolves `exited` when the process is disposed', async () => {
		const started = await WorkerdRuntime.start({
			config: helloConfig('bye'),
			onStderrLine: () => {},
			onStdoutLine: () => {},
		});

		expect(Result.isOk(started)).toBe(true);
		if (!Result.isOk(started)) return;

		await started.value.dispose();
		await expect(started.value.exited).resolves.toBeDefined();
	});

	it('returns WorkerdStartupError with stderr for an invalid config', async () => {
		const started = await WorkerdRuntime.start({
			config: 'this is not a capnp config',
			onStderrLine: () => {},
			onStdoutLine: () => {},
		});

		expect(Result.isError(started)).toBe(true);
		if (Result.isError(started)) {
			expect(started.error).toBeInstanceOf(WorkerdStartupError);
			if (started.error instanceof WorkerdStartupError) {
				expect(started.error.stderr.length).toBeGreaterThan(0);
			}
		}
	});

	it('returns WorkerdAddressInUseError when the port is taken', async () => {
		const port = await new Promise<number>((resolve, reject) => {
			blocker = createServer();
			blocker.once('error', reject);
			blocker.listen(0, '127.0.0.1', () => {
				const address = blocker?.address();
				if (
					address === null ||
					address === undefined ||
					typeof address === 'string'
				) {
					reject(new Error('no port'));
					return;
				}
				resolve(address.port);
			});
		});

		const started = await WorkerdRuntime.start({
			config: helloConfig('blocked', port).replaceAll('localhost', '127.0.0.1'),
			host: '127.0.0.1',
			onStderrLine: () => {},
			onStdoutLine: () => {},
		});

		expect(Result.isError(started)).toBe(true);
		if (Result.isError(started)) {
			expect(started.error).toBeInstanceOf(WorkerdAddressInUseError);
		}
	});
});
