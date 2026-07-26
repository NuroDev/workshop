import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

import { Result } from 'better-result';
import { afterEach, describe, expect, it } from 'vitest';
import { bundleWorker } from '~/bundle';

describe('bundleWorker', () => {
	const dirs: Array<string> = [];

	afterEach(async () => {
		for (const dir of dirs.splice(0)) {
			await rm(dir, { force: true, recursive: true });
		}
	});

	async function project(files: Record<string, string>): Promise<string> {
		const dir = await mkdtemp(`${tmpdir()}/nanoflare-bundle-test-`);
		dirs.push(dir);
		for (const [name, content] of Object.entries(files)) {
			await writeFile(`${dir}/${name}`, content, 'utf8');
		}
		return dir;
	}

	it('bundles TypeScript into a single ES module string', async () => {
		const dir = await project({
			'helper.ts': 'export const greeting: string = "hi";',
			'index.ts':
				'import { greeting } from "./helper";\nexport default { fetch: () => new Response(greeting) };',
		});

		const result = await bundleWorker({ cwd: dir, entry: 'index.ts' });

		expect(Result.isOk(result), JSON.stringify(result)).toBe(true);
		if (!Result.isOk(result)) return;
		// Imports are inlined and types stripped.
		expect(result.value).toContain('export');
		expect(result.value).toContain('"hi"');
		expect(result.value).not.toContain('./helper');
		expect(result.value).not.toContain(': string');
	});

	it('leaves cloudflare: and node: specifiers external', async () => {
		const dir = await project({
			'index.ts':
				'import { env } from "cloudflare:workers";\nexport default { fetch: () => new Response(String(env)) };',
		});

		const result = await bundleWorker({ cwd: dir, entry: 'index.ts' });

		expect(Result.isOk(result)).toBe(true);
		if (Result.isOk(result)) expect(result.value).toContain('cloudflare:workers');
	});

	it('writes nothing to disk', async () => {
		const dir = await project({
			'index.ts': 'export default { fetch: () => new Response("x") };',
		});

		const result = await bundleWorker({ cwd: dir, entry: 'index.ts' });
		// Assert success: a failed bundle also writes nothing, so without this
		// the test would pass for the wrong reason.
		expect(Result.isOk(result), JSON.stringify(result)).toBe(true);

		const { readdir } = await import('node:fs/promises');
		expect((await readdir(dir)).sort()).toStrictEqual(['index.ts']);
	});

	it('returns a BundleError naming the entry when it cannot resolve', async () => {
		const dir = await project({ 'index.ts': 'import "./nope";' });

		const result = await bundleWorker({ cwd: dir, entry: 'index.ts' });

		expect(Result.isError(result)).toBe(true);
		if (Result.isError(result)) {
			expect(result.error.entry).toBe('index.ts');
			expect(result.error.message).toContain('index.ts');
		}
	});
});
