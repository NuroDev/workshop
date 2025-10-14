import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getUrlFromCard } from '~/parsers/shared/url';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('url', () => {
			describe('getUrlFromCard', () => {
				it('should convert relative URL to absolute URL', () => {
					const html = '<a href="/event/1234/champions-2024"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getUrlFromCard(el as Element);

					expect(result).toBe('https://www.vlr.gg/event/1234/champions-2024');
				});

				it('should handle relative URL with query parameters', () => {
					const html = '<a href="/event/5678/masters-tokyo?tab=overview"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getUrlFromCard(el as Element);

					expect(result).toBe(
						'https://www.vlr.gg/event/5678/masters-tokyo?tab=overview',
					);
				});

				it('should handle relative URL with trailing slash', () => {
					const html = '<a href="/event/9999/event-name/"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getUrlFromCard(el as Element);

					expect(result).toBe('https://www.vlr.gg/event/9999/event-name/');
				});

				it('should handle short relative URL', () => {
					const html = '<a href="/event/123"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getUrlFromCard(el as Element);

					expect(result).toBe('https://www.vlr.gg/event/123');
				});

				it('should handle relative URL with hash', () => {
					const html = '<a href="/event/456/vct-2025#matches"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getUrlFromCard(el as Element);

					expect(result).toBe('https://www.vlr.gg/event/456/vct-2025#matches');
				});

				it('should throw error when href attribute is missing', () => {
					const html = '<a></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getUrlFromCard(el as Element)).toThrow(
						'No `href` attribute found in event card',
					);
				});

				it('should throw error when href attribute is empty', () => {
					const html = '<a href=""></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getUrlFromCard(el as Element)).toThrow(
						'No `href` attribute found in event card',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getUrlFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
