import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

import { Result } from 'better-result';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EntryNotFoundError, resolveEntry } from '~/entry';

describe('resolveEntry', () => {
	let cwd: string;

	beforeEach(async () => {
		cwd = await mkdtemp(`${tmpdir()}/nanoflare-entry-test-`);
	});

	afterEach(async () => {
		await rm(cwd, { force: true, recursive: true });
	});

	it('accepts an explicit entry that exists', async () => {
		await writeFile(`${cwd}/worker.ts`, 'export default {};');

		const result = resolveEntry(cwd, 'worker.ts');

		expect(Result.isOk(result)).toBe(true);
		if (Result.isOk(result)) expect(result.value).toBe('worker.ts');
	});

	it('rejects an explicit entry that does not exist', () => {
		const result = resolveEntry(cwd, 'missing.ts');

		expect(Result.isError(result)).toBe(true);
		if (Result.isError(result)) {
			expect(result.error).toBeInstanceOf(EntryNotFoundError);
			expect(result.error.message).toContain('missing.ts');
		}
	});

	it('auto-detects src/index.ts', async () => {
		const { mkdir } = await import('node:fs/promises');
		await mkdir(`${cwd}/src`);
		await writeFile(`${cwd}/src/index.ts`, 'export default {};');

		const result = resolveEntry(cwd);

		expect(Result.isOk(result)).toBe(true);
		if (Result.isOk(result)) expect(result.value).toBe('src/index.ts');
	});

	it('errors with candidates when nothing is found', () => {
		const result = resolveEntry(cwd);

		expect(Result.isError(result)).toBe(true);
		if (Result.isError(result)) {
			expect(result.error.candidates).toContain('src/index.ts');
			expect(result.error.message).toContain('nanoflare dev');
		}
	});
});
