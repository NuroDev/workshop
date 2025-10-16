import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getNewsIdFromCard } from '~/parsers/news/id';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('news', () => {
		describe('id', () => {
			describe('getNewsIdFromCard', () => {
				it('should extract news ID from valid href', () => {
					const html = `
						<a class="wf-module-item" href="/204956/sentinels-sign-former-eg-player"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsIdFromCard(el as Element);

					expect(result).toBe(204956);
				});

				it('should extract ID from URL with multiple segments', () => {
					const html = `
						<a class="wf-module-item" href="/198234/team-liquid-announce-roster-changes-for-2025"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsIdFromCard(el as Element);

					expect(result).toBe(198234);
				});

				it('should handle IDs with different lengths', () => {
					const html = `
						<a class="wf-module-item" href="/12345/short-article-title"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsIdFromCard(el as Element);

					expect(result).toBe(12345);
				});

				it('should handle large news IDs', () => {
					const html = `
						<a class="wf-module-item" href="/9999999/very-long-article-title-with-many-words"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsIdFromCard(el as Element);

					expect(result).toBe(9999999);
				});

				it('should return null for href="//"', () => {
					const html = `
						<a class="wf-module-item" href="//"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsIdFromCard(el as Element);

					expect(result).toBeNull();
				});

				it('should throw error when href attribute is missing', () => {
					const html = `
						<a class="wf-module-item"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsIdFromCard(el as Element)).toThrow(
						'No `href` attribute found on element',
					);
				});

				it('should throw error when ID is not found in URL pattern', () => {
					const html = `
						<a class="wf-module-item" href="/invalid-url-format"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsIdFromCard(el as Element)).toThrow(
						'No `id` found in URL',
					);
				});

				it('should handle URL with query parameters', () => {
					const html = `
						<a class="wf-module-item" href="/189012/article-title?ref=homepage"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsIdFromCard(el as Element);

					expect(result).toBe(189012);
				});

				it('should handle URL with fragment', () => {
					const html = `
						<a class="wf-module-item" href="/185678/article-title#section1"></a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsIdFromCard(el as Element);

					expect(result).toBe(185678);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getNewsIdFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
