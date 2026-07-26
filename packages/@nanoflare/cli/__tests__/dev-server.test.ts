import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { type NanoflareConfig, NanoflareConfigSchema } from '@nanoflare/config';
import { Result } from 'better-result';
import { afterEach, describe, expect, it } from 'vitest';
import {
	BundleError,
	type DevServer,
	type DevServerEvent,
	startDevServer,
} from '~/dev-server';

const FIXTURES_DIR = fileURLToPath(new URL('fixtures/', import.meta.url)).replace(
	/\/$/,
	'',
);

interface EventCollector {
	events: Array<DevServerEvent>;
	onEvent: (event: DevServerEvent) => void;
	waitFor: (type: DevServerEvent['type']) => Promise<DevServerEvent>;
}

function createEventCollector(): EventCollector {
	const events: Array<DevServerEvent> = [];
	const waiters: Array<{ resolve: (event: DevServerEvent) => void; type: string }> = [];
	return {
		events,
		onEvent(event) {
			events.push(event);
			for (const waiter of waiters.splice(0)) {
				if (waiter.type === event.type) {
					waiter.resolve(event);
				} else {
					waiters.push(waiter);
				}
			}
		},
		waitFor(type) {
			const existing = events.find((event) => event.type === type);
			if (existing !== undefined) return Promise.resolve(existing);
			return new Promise((resolve) => {
				waiters.push({ resolve, type });
			});
		},
	};
}

function testConfig(
	overrides: Partial<Parameters<typeof NanoflareConfigSchema.parse>[0]> = {},
): NanoflareConfig {
	return NanoflareConfigSchema.parse({
		entry: 'src/index.ts',
		name: 'hello',
		port: 0,
		...(overrides as object),
	});
}

describe('startDevServer', () => {
	let server: DevServer | undefined;
	const tempDirs: Array<string> = [];

	async function makeTempDir(prefix: string): Promise<string> {
		const dir = await mkdtemp(`${tmpdir()}/${prefix}`);
		tempDirs.push(dir);
		return dir;
	}

	afterEach(async () => {
		await server?.dispose();
		server = undefined;
		for (const dir of tempDirs.splice(0)) {
			await rm(dir, { force: true, recursive: true });
		}
	});

	it('bundles and serves the fixture worker through the entry worker', async () => {
		const collector = createEventCollector();
		const started = await startDevServer({
			config: testConfig(),
			cwd: `${FIXTURES_DIR}/hello`,
			onEvent: collector.onEvent,
			outDir: await makeTempDir('nanoflare-out-'),
		});

		expect(Result.isOk(started), JSON.stringify(started)).toBe(true);
		if (!Result.isOk(started)) return;
		server = started.value;

		const response = await fetch(new URL('/testing', server.url));
		expect(response.status).toBe(200);
		expect(await response.text()).toBe('hello from /testing');

		// The request must have flowed through the entry worker's logger.
		await expect
			.poll(() =>
				collector.events.some(
					(event) =>
						event.type === 'runtime-stdout' &&
						/^GET \/testing 200 \(\d+ms\)$/.test(event.line),
				),
			)
			.toBe(true);
	});

	it('hot-reloads when the entry changes', async () => {
		const projectDir = await makeTempDir('nanoflare-project-');
		await mkdir(`${projectDir}/src`, { recursive: true });
		const entryPath = `${projectDir}/src/index.ts`;
		await writeFile(
			entryPath,
			'export default { fetch: () => new Response("version one") };',
		);

		const collector = createEventCollector();
		const started = await startDevServer({
			config: testConfig(),
			cwd: projectDir,
			onEvent: collector.onEvent,
			outDir: await makeTempDir('nanoflare-out-'),
		});

		expect(Result.isOk(started), JSON.stringify(started)).toBe(true);
		if (!Result.isOk(started)) return;
		server = started.value;

		expect(await (await fetch(server.url)).text()).toBe('version one');

		await writeFile(
			entryPath,
			'export default { fetch: () => new Response("version two") };',
		);
		await collector.waitFor('reload');

		expect(await (await fetch(server.url)).text()).toBe('version two');
	});

	it('settles rather than hanging when an onEvent handler throws', async () => {
		const projectDir = await makeTempDir('nanoflare-project-');
		await mkdir(`${projectDir}/src`, { recursive: true });
		await writeFile(
			`${projectDir}/src/index.ts`,
			'export default { fetch: () => new Response("ok") };',
		);

		// `ready` is emitted from inside the restart queue. An unguarded throw
		// there used to leave `startDevServer` pending forever and poison the
		// queue for every later rebuild.
		const started = await startDevServer({
			config: testConfig(),
			cwd: projectDir,
			onEvent: (event) => {
				if (event.type === 'ready') throw new Error('handler blew up');
			},
			outDir: await makeTempDir('nanoflare-out-'),
		});

		expect(Result.isError(started)).toBe(true);
		if (Result.isError(started)) {
			expect(started.error.message).toContain('handler blew up');
		}
	});

	it('returns a BundleError when the entry cannot be bundled', async () => {
		const projectDir = await makeTempDir('nanoflare-project-');
		await mkdir(`${projectDir}/src`, { recursive: true });
		await writeFile(
			`${projectDir}/src/index.ts`,
			'import { missing } from "./does-not-exist";\nexport default { fetch: () => new Response(missing) };',
		);

		const started = await startDevServer({
			config: testConfig(),
			cwd: projectDir,
			onEvent: () => {},
			outDir: await makeTempDir('nanoflare-out-'),
		});

		expect(Result.isError(started)).toBe(true);
		if (Result.isError(started)) {
			expect(started.error).toBeInstanceOf(BundleError);
		}
	});

	it('returns a runtime error when the bundle crashes workerd at startup', async () => {
		const projectDir = await makeTempDir('nanoflare-project-');
		await mkdir(`${projectDir}/src`, { recursive: true });
		// Bundles fine, but throws at module scope when workerd evaluates it.
		await writeFile(
			`${projectDir}/src/index.ts`,
			'throw new Error("boom at startup");\nexport default { fetch: () => new Response("never") };',
		);

		const started = await startDevServer({
			config: testConfig(),
			cwd: projectDir,
			onEvent: () => {},
			outDir: await makeTempDir('nanoflare-out-'),
		});

		expect(Result.isError(started)).toBe(true);
		if (Result.isError(started)) {
			expect(started.error).not.toBeInstanceOf(BundleError);
		}
	});
});
