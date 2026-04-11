import { describe, expect, it } from 'vitest';
import { createSlug, generateDefaultKey } from '~/utils/slug';

describe('createSlug', () => {
	it('lowercases and strips special characters', () => {
		expect(createSlug('My Photo.jpg')).toBe('my-photo.jpg');
	});

	it('strips accents', () => {
		expect(createSlug('café-résumé.pdf')).toBe('cafe-resume.pdf');
	});

	it('replaces multiple special chars with a single dash', () => {
		expect(createSlug('hello   world!!!.png')).toBe('hello-world.png');
	});

	it('removes leading and trailing dashes from the name', () => {
		expect(createSlug('--hello--.txt')).toBe('hello.txt');
	});

	it('handles files without extensions', () => {
		expect(createSlug('README')).toBe('readme');
	});

	it('lowercases the extension', () => {
		expect(createSlug('photo.JPG')).toBe('photo.jpg');
	});

	it('handles files with multiple dots', () => {
		expect(createSlug('archive.tar.gz')).toBe('archive-tar.gz');
	});
});

describe('generateDefaultKey', () => {
	it('includes the prefix and a UUID pattern', () => {
		const key = generateDefaultKey('test.jpg', 'uploads/');
		expect(key).toMatch(
			/^uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-test\.jpg$/,
		);
	});

	it('works with empty prefix', () => {
		const key = generateDefaultKey('test.jpg', '');
		expect(key).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-test\.jpg$/,
		);
	});
});
