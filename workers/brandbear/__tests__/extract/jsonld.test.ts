import { describe, expect, it } from 'vitest';
import { extractJsonLd } from '~/extract/jsonld';

import manifestAndIcons from '../fixtures/html/manifest-and-icons.html?raw';

describe('extractJsonLd', () => {
	it('reads Organization name, description, logo, and sameAs', () => {
		const result = extractJsonLd(manifestAndIcons, 'https://bigco.com/');

		expect(result.name).toBe('Bigco Inc.');
		expect(result.description).toBe('We do big things.');
		expect(result.logoUrl).toBe('https://bigco.com/logo.svg');

		const kinds = result.socials.map((s) => s.kind);
		expect(kinds).toContain('twitter');
		expect(kinds).toContain('linkedin');
	});
});
