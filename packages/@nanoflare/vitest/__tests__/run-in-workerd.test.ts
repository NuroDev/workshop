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

		// The harness returns a tree; flatten it for assertions.
		const states = new Map<string, string | undefined>();
		const walk = (nodes: typeof result.value.tasks, prefix: string): void => {
			for (const node of nodes) {
				const name = prefix ? `${prefix} > ${node.name}` : node.name;
				if (node.type === 'test') states.set(name, node.state);
				else walk(node.tasks ?? [], name);
			}
		};
		walk(result.value.tasks, '');

		expect(states.get('math > adds up')).toBe('pass');
		expect(states.get('math > reports failures')).toBe('fail');
		expect(states.get('runs at top level')).toBe('pass');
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
