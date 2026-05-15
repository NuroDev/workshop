import { describe, expect, it } from 'vitest';
import { classifySocial } from '~/extract/socials';

describe('classifySocial', () => {
	it('classifies twitter / x.com', () => {
		expect(classifySocial('https://twitter.com/vercel')?.kind).toBe('twitter');
		expect(classifySocial('https://x.com/vercel')?.kind).toBe('twitter');
	});

	it('classifies github org', () => {
		const result = classifySocial('https://github.com/vercel');
		expect(result?.kind).toBe('github');
		expect(result?.handle).toBe('vercel');
	});

	it('classifies linkedin /company/ pages', () => {
		const result = classifySocial('https://www.linkedin.com/company/acme');
		expect(result?.kind).toBe('linkedin');
		expect(result?.handle).toBe('acme');
	});

	it('rejects share / intent URLs', () => {
		expect(classifySocial('https://twitter.com/intent/tweet')).toBeNull();
		expect(classifySocial('https://www.facebook.com/sharer')).toBeNull();
	});

	it('returns null for unknown hosts', () => {
		expect(classifySocial('https://example.com/foo')).toBeNull();
	});

	it('returns null for malformed urls', () => {
		expect(classifySocial('not-a-url')).toBeNull();
	});
});
