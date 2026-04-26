import { describe, expect, it } from 'vitest';
import { cn } from '~/utils/cn';

describe('cn', () => {
	it('joins multiple classes into a single string', () => {
		expect(cn('a', 'b', 'c')).toBe('a b c');
	});

	it('drops falsy values', () => {
		expect(cn('a', false, null, undefined, 'b')).toBe('a b');
	});

	it('supports conditional object notation', () => {
		expect(cn({ a: true, b: false, c: true })).toBe('a c');
	});

	it('merges conflicting Tailwind utilities', () => {
		expect(cn('p-2', 'p-4')).toBe('p-4');
		expect(cn('text-red-500', 'text-blue-500')).toBe('text-blue-500');
	});
});
