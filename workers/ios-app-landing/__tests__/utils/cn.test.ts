import { describe, expect, it } from 'vitest';
import { cn } from '~/utils/cn';

describe('cn', () => {
	it('merges conflicting tailwind utilities, last wins', () => {
		expect(cn('px-2', 'px-4')).toBe('px-4');
	});

	it('joins conditional classes, dropping falsy values', () => {
		const condition = false as boolean;
		expect(cn('text-sm', condition && 'hidden', 'font-medium')).toBe(
			'text-sm font-medium',
		);
	});
});
