// A fixture test file, written the way a user would. It is bundled together
// with the harness and executed inside workerd — never directly in Node.
import { describe, test } from '@vitest/runner';

function add(a: number, b: number): number {
	return a + b;
}

describe('math', () => {
	test('adds up', () => {
		if (add(1, 1) !== 2) throw new Error('arithmetic is broken');
	});

	test('reports failures', () => {
		throw new Error('deliberate failure');
	});
});

test('runs at top level', () => {});
