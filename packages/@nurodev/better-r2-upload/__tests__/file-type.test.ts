import { describe, expect, it } from 'vitest';
import { isFileTypeAllowed } from '~/utils/file-type';

describe('isFileTypeAllowed', () => {
	it('allows all types when allowedTypes is empty', () => {
		expect(isFileTypeAllowed('image/png', [])).toBe(true);
		expect(isFileTypeAllowed('application/pdf', [])).toBe(true);
	});

	it('matches exact MIME types', () => {
		expect(isFileTypeAllowed('image/png', ['image/png'])).toBe(true);
		expect(isFileTypeAllowed('image/jpeg', ['image/png'])).toBe(false);
	});

	it('matches wildcard patterns', () => {
		expect(isFileTypeAllowed('image/png', ['image/*'])).toBe(true);
		expect(isFileTypeAllowed('image/jpeg', ['image/*'])).toBe(true);
		expect(isFileTypeAllowed('application/pdf', ['image/*'])).toBe(false);
	});

	it('matches universal wildcards', () => {
		expect(isFileTypeAllowed('image/png', ['*'])).toBe(true);
		expect(isFileTypeAllowed('image/png', ['*/*'])).toBe(true);
	});

	it('matches any of multiple patterns', () => {
		expect(isFileTypeAllowed('application/pdf', ['image/*', 'application/pdf'])).toBe(
			true,
		);
		expect(isFileTypeAllowed('image/png', ['image/*', 'application/pdf'])).toBe(true);
		expect(isFileTypeAllowed('text/plain', ['image/*', 'application/pdf'])).toBe(
			false,
		);
	});

	it('is case-insensitive', () => {
		expect(isFileTypeAllowed('IMAGE/PNG', ['image/png'])).toBe(true);
		expect(isFileTypeAllowed('image/png', ['IMAGE/*'])).toBe(true);
	});
});
