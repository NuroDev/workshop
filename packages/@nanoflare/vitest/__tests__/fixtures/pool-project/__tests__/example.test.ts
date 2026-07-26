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
