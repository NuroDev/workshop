import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getIdFromCard } from '~/parsers/events/id';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('id', () => {
			describe('getIdFromCard', () => {
				it('should extract id from valid event URL', () => {
					const html = '<a href="/event/1234/some-event-name"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getIdFromCard(el as Element);

					expect(result).toBe(1234);
				});

				it('should extract id from full URL with trailing path', () => {
					const html = '<a href="/event/5678/champions-2024/matches"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getIdFromCard(el as Element);

					expect(result).toBe(5678);
				});

				it('should extract id from URL with just id', () => {
					const html = '<a href="/event/9999/"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getIdFromCard(el as Element);

					expect(result).toBe(9999);
				});

				it('should parse multi-digit id correctly', () => {
					const html = '<a href="/event/123456789/event-name"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getIdFromCard(el as Element);

					expect(result).toBe(123456789);
				});

				it('should throw error when href attribute is missing', () => {
					const html = '<a></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getIdFromCard(el as Element)).toThrow(
						'No `href` attribute found on element',
					);
				});

				it('should throw error when URL does not match pattern', () => {
					const html = '<a href="/invalid/path"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getIdFromCard(el as Element)).toThrow(
						'No `id` found in URL',
					);
				});

				it('should throw error when id is not in URL', () => {
					const html = '<a href="/event/"></a>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getIdFromCard(el as Element)).toThrow(
						'No `id` found in URL',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getIdFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
