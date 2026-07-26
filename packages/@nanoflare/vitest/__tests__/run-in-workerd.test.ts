import { fileURLToPath } from 'node:url';

import { Result } from 'better-result';
import { describe, expect, it } from 'vitest';
import { runTestFileInWorkerd } from '~/run-in-workerd';

const DIR = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '');

describe('runTestFileInWorkerd', () => {
	it('collects real pass and fail states from inside workerd', async () => {
		const result = await runTestFileInWorkerd({
			cwd: DIR,
			entry: 'fixtures/example.test.ts',
		});

		expect(Result.isOk(result), JSON.stringify(result)).toBe(true);
		if (!Result.isOk(result)) return;

		const byName = new Map(
			result.value.results.map((entry) => [entry.name, entry.state]),
		);
		expect(byName.get('math > adds up')).toBe('pass');
		expect(byName.get('math > reports failures')).toBe('fail');
		expect(byName.get('runs at top level')).toBe('pass');
	});

	it('reports a TestRunError when the test file cannot be bundled', async () => {
		const result = await runTestFileInWorkerd({
			cwd: DIR,
			entry: 'fixtures/missing.test.ts',
		});

		expect(Result.isError(result)).toBe(true);
		if (Result.isError(result)) {
			expect(result.error.message).toContain('bundling');
		}
	});
});
